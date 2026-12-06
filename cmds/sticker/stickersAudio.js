import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'
import { prepareWAMessageMedia, proto } from 'baileys'

// ═══════════════════════════════════════════
//  CONFIGURACIÓN
// ═══════════════════════════════════════════
const TMP_DIR = './tmp' // Carpeta temporal (debe existir)
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg'

const MAX_AUDIO_SECONDS = 90
const MAX_WEBP_SECONDS = 10
const MAX_WEBP_BYTES = 880 * 1024

const execFileAsync = promisify(execFile)

// ═══════════════════════════════════════════
//  PARCHEAR PROTO DE BAILEYS PARA AUDIO EN STICKERS
// ═══════════════════════════════════════════
function patchProto() {
  const M = proto?.Message
  if (!M || M.__ellenAudioStickerPatched) return

  if (M.StickerMessage) {
    const prevStickerEncode = M.StickerMessage.encode
    M.StickerMessage.encode = function (message, writer) {
      const audio = message?.audioMessage
      if (audio && Object.prototype.hasOwnProperty.call(message, 'audioMessage')) {
        delete message.audioMessage
      }
      const w = prevStickerEncode.call(this, message, writer)
      if (audio && M.AudioMessage) {
        message.audioMessage = audio
        M.AudioMessage.encode(audio, w.uint32(210).fork()).ldelim()
      }
      return w
    }

    if (typeof M.StickerMessage.fromObject === 'function') {
      const prevStickerFromObject = M.StickerMessage.fromObject
      M.StickerMessage.fromObject = function (object) {
        const msg = prevStickerFromObject.call(this, object)
        if (object?.audioMessage) {
          msg.audioMessage = M.AudioMessage?.fromObject
            ? M.AudioMessage.fromObject(object.audioMessage)
            : object.audioMessage
        }
        return msg
      }
    }
  }

  const prevMessageEncode = M.encode
  M.encode = function (message, writer) {
    const asm = message?.audioStickerMessage
    if (asm) {
      if (Object.prototype.hasOwnProperty.call(message, 'stickerMessage')) {
        delete message.stickerMessage
      }
      if (Object.prototype.hasOwnProperty.call(message, 'audioStickerMessage')) {
        delete message.audioStickerMessage
      }
    }
    const w = prevMessageEncode.call(this, message, writer)
    if (asm && M.FutureProofMessage) {
      message.audioStickerMessage = asm
      M.FutureProofMessage.encode(asm, w.uint32(1074).fork()).ldelim()
    }
    return w
  }

  if (typeof M.fromObject === 'function') {
    const prevMessageFromObject = M.fromObject
    M.fromObject = function (object) {
      const msg = prevMessageFromObject.call(this, object)
      if (object?.audioStickerMessage) {
        const inner = object.audioStickerMessage.message || object.audioStickerMessage
        if (
          inner?.stickerMessage &&
          object.audioStickerMessage.message?.stickerMessage?.audioMessage
        ) {
          inner.stickerMessage.audioMessage =
            object.audioStickerMessage.message.stickerMessage.audioMessage
        }
        msg.audioStickerMessage = { message: inner }
        delete msg.stickerMessage
        if (inner) Object.setPrototypeOf(msg, inner)
      }
      return msg
    }
  }

  M.__ellenAudioStickerPatched = true
}

patchProto()

// ═══════════════════════════════════════════
//  FUNCIONES UTILITARIAS
// ═══════════════════════════════════════════
function tmpFile(prefix, ext) {
  return path.join(TMP_DIR, `${prefix}_${randomBytes(6).toString('hex')}.${ext}`)
}

function isAnimatedWebp(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) return false
  if (buf.toString('ascii', 12, 16) === 'VP8X' && (buf[20] & 0x02) !== 0) return true
  return buf.includes(Buffer.from('ANIM'))
}

function isWebp(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 16 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  )
}

function buildExifPayload(packname, author, emojis = ['🔊']) {
  const json = {
    'sticker-pack-id': 'com.ellen.bot.audiosticker',
    'sticker-pack-name': String(packname ?? ''),
    'sticker-pack-publisher': String(author ?? ''),
    emojis,
  }
  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ])
  const jsonBuff = Buffer.from(JSON.stringify(json), 'utf-8')
  const exif = Buffer.concat([exifAttr, jsonBuff])
  exif.writeUIntLE(jsonBuff.length, 14, 4)
  return exif
}

function injectExifRiffFallback(webpBuffer, exifData) {
  if (!isWebp(webpBuffer)) return webpBuffer

  const chunks = []
  let offset = 12
  let hasVp8x = false
  let isAnim = false

  while (offset + 8 <= webpBuffer.length) {
    const id = webpBuffer.toString('ascii', offset, offset + 4)
    const size = webpBuffer.readUInt32LE(offset + 4)
    const padded = size + (size % 2)
    const end = Math.min(webpBuffer.length, offset + 8 + padded)
    const rawChunk = Buffer.from(webpBuffer.subarray(offset, end))

    if (id === 'VP8X') hasVp8x = true
    if (id === 'ANIM' || id === 'ANMF') isAnim = true
    if (id !== 'EXIF') chunks.push({ id, rawChunk })

    offset = end
  }

  if (!hasVp8x) {
    const vp8x = Buffer.alloc(18)
    vp8x.write('VP8X', 0, 4, 'ascii')
    vp8x.writeUInt32LE(10, 4)
    vp8x[8] = 0x18
    vp8x.writeUIntLE(511, 12, 3)
    vp8x.writeUIntLE(511, 15, 3)
    chunks.unshift({ id: 'VP8X', rawChunk: vp8x })
  } else {
    const vp8xEntry = chunks.find((c) => c.id === 'VP8X')
    if (vp8xEntry && vp8xEntry.rawChunk.length >= 18) {
      vp8xEntry.rawChunk[8] |= 0x08
      if (isAnim) vp8xEntry.rawChunk[8] |= 0x02
    }
  }

  const padByte = exifData.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0)
  const exifHeader = Buffer.alloc(8)
  exifHeader.write('EXIF', 0, 4, 'ascii')
  exifHeader.writeUInt32LE(exifData.length, 4)
  chunks.push({ id: 'EXIF', rawChunk: Buffer.concat([exifHeader, exifData, padByte]) })

  const body = Buffer.concat(chunks.map((c) => c.rawChunk))
  const header = Buffer.alloc(12)
  header.write('RIFF', 0, 4, 'ascii')
  header.writeUInt32LE(body.length + 4, 4)
  header.write('WEBP', 8, 4, 'ascii')

  return Buffer.concat([header, body])
}

async function addStickerExif(webpBuffer, packname, author, emojis) {
  const exifData = buildExifPayload(packname, author, emojis)
  try {
    const webpMod = await import('node-webpmux')
    const WebpImage = webpMod.default?.Image || webpMod.Image || webpMod.default
    if (WebpImage) {
      const img = new WebpImage()
      await img.load(webpBuffer)
      img.exif = exifData
      const out = await img.save(null)
      if (Buffer.isBuffer(out) && out.length) return out
    }
  } catch {
    // Fallback si node-webpmux no está disponible
  }
  return injectExifRiffFallback(webpBuffer, exifData)
}

// ═══════════════════════════════════════════
//  CONVERSIÓN DE VIDEO A WEBP ANIMADO
// ═══════════════════════════════════════════
async function videoBufferToAnimatedWebp(buffer) {
  const inPath = tmpFile('as_vid', 'mp4')
  const outPath = tmpFile('as_out', 'webp')

  const encodeAttempt = async (fps, quality) => {
    await execFileAsync(FFMPEG, [
      '-y',
      '-i', inPath,
      '-t', String(MAX_WEBP_SECONDS),
      '-vf',
      `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
      '-c:v', 'libwebp',
      '-lossless', '0',
      '-compression_level', '6',
      '-q:v', String(quality),
      '-loop', '0',
      '-preset', 'picture',
      '-an',
      '-vsync', '0',
      outPath,
    ])
    return fs.readFile(outPath)
  }

  try {
    await fs.mkdir(TMP_DIR, { recursive: true })
    await fs.writeFile(inPath, buffer)
    const profiles = [
      [10, 50],
      [8, 36],
      [6, 24],
      [5, 16],
    ]
    let webp = null
    for (const [fps, quality] of profiles) {
      webp = await encodeAttempt(fps, quality)
      if (webp.length <= MAX_WEBP_BYTES) break
    }
    return webp
  } finally {
    await fs.unlink(inPath).catch(() => {})
    await fs.unlink(outPath).catch(() => {})
  }
}

// ═══════════════════════════════════════════
//  CONVERSIÓN DE IMAGEN A WEBP
// ═══════════════════════════════════════════
async function imageBufferToWebp(buffer) {
  try {
    const sharp = (await import('sharp')).default
    return await sharp(buffer, { animated: true })
      .rotate()
      .resize(512, 512, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 82 })
      .toBuffer()
  } catch {
    const inPath = tmpFile('as_img', 'jpg')
    const outPath = tmpFile('as_img_out', 'webp')
    try {
      await fs.mkdir(TMP_DIR, { recursive: true })
      await fs.writeFile(inPath, buffer)
      await execFileAsync(FFMPEG, [
        '-y',
        '-i', inPath,
        '-vf',
        'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1',
        '-c:v', 'libwebp',
        '-lossless', '0',
        '-q:v', '80',
        '-an',
        outPath,
      ])
      return await fs.readFile(outPath)
    } finally {
      await fs.unlink(inPath).catch(() => {})
      await fs.unlink(outPath).catch(() => {})
    }
  }
}

// ═══════════════════════════════════════════
//  CONSTRUIR STICKER
// ═══════════════════════════════════════════
async function buildSticker(buffer, kind, packname, author, emojis) {
  let rawWebp = buffer
  if (kind === 'video') {
    rawWebp = await videoBufferToAnimatedWebp(buffer)
  } else if (kind === 'sticker' && isWebp(buffer)) {
    rawWebp = buffer
  } else {
    rawWebp = await imageBufferToWebp(buffer)
  }
  return addStickerExif(rawWebp, packname, author, emojis)
}

// ═══════════════════════════════════════════
//  AUDIO: PARSEAR DURACIÓN DE FFMPEG
// ═══════════════════════════════════════════
function parseFfmpegDuration(stderrText) {
  const matches = [...String(stderrText || '').matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)]
  if (!matches.length) return 0
  const last = matches[matches.length - 1]
  const seconds = Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])
  return Number.isFinite(seconds) ? seconds : 0
}

function generateWaveform(seedBuf, length = 64) {
  const waveform = Buffer.alloc(length)
  for (let i = 0; i < length; i++) {
    const b = seedBuf && seedBuf.length ? seedBuf[(i * 19 + 7) % seedBuf.length] : i * 11
    waveform[i] = 18 + (b % 76)
  }
  return waveform
}

// ═══════════════════════════════════════════
//  CONVERTIR A OGG OPUS (FORMATO DE AUDIO DE WHATSAPP)
// ═══════════════════════════════════════════
async function convertToOggOpus(buffer, ext = 'mp3') {
  const inPath = tmpFile('ptt_in', ext)
  const outPath = tmpFile('ptt_out', 'ogg')
  try {
    await fs.mkdir(TMP_DIR, { recursive: true })
    await fs.writeFile(inPath, buffer)
    const { stderr } = await execFileAsync(FFMPEG, [
      '-y',
      '-i', inPath,
      '-vn',
      '-map', '0:a:0',
      '-t', String(MAX_AUDIO_SECONDS),
      '-af', 'aresample=48000:async=1:first_pts=0',
      '-c:a', 'libopus',
      '-b:a', '48k',
      '-vbr', 'on',
      '-compression_level', '10',
      '-ac', '1',
      '-ar', '48000',
      '-application', 'audio',
      '-avoid_negative_ts', 'make_zero',
      '-f', 'ogg',
      outPath,
    ])
    const oggBuffer = await fs.readFile(outPath)
    if (!oggBuffer || oggBuffer.length < 200) throw new Error('Pista de audio vacía.')
    return { oggBuffer, realSeconds: parseFfmpegDuration(stderr) }
  } finally {
    await fs.unlink(inPath).catch(() => {})
    await fs.unlink(outPath).catch(() => {})
  }
}

// ═══════════════════════════════════════════
//  CONSTRUIR MENSAJE DE AUDIO
// ═══════════════════════════════════════════
async function buildAudioMessageFromBuffer(sock, buffer, ext, fallbackSeconds = 0, targetChat = '') {
  const { oggBuffer, realSeconds } = await convertToOggOpus(buffer, ext)
  const isNewsletter = String(targetChat || '').endsWith('@newsletter')
  const uploadOptions = {
    upload: sock.waUploadToServer,
    ...(isNewsletter ? { jid: targetChat, isNewsletter: true } : {}),
  }

  const { audioMessage } = await prepareWAMessageMedia(
    { audio: oggBuffer, mimetype: 'audio/ogg; codecs=opus', ptt: true },
    uploadOptions,
  )

  const chosenSeconds = realSeconds > 0 ? realSeconds : fallbackSeconds > 0 ? fallbackSeconds : 5
  audioMessage.seconds = Math.max(1, Math.min(MAX_AUDIO_SECONDS, Math.round(chosenSeconds)))
  audioMessage.ptt = true
  audioMessage.mimetype = 'audio/ogg; codecs=opus'
  if (!audioMessage.waveform || !audioMessage.waveform.length) {
    audioMessage.waveform = generateWaveform(oggBuffer)
  }
  return audioMessage
}

// ═══════════════════════════════════════════
//  ENVIAR STICKER CON AUDIO
// ═══════════════════════════════════════════
async function sendAudioSticker(sock, targetChat, stickerBuffer, isAnimated, audioMsg) {
  const isNewsletter = String(targetChat || '').endsWith('@newsletter')
  const uploadOptions = {
    upload: sock.waUploadToServer,
    ...(isNewsletter ? { jid: targetChat, isNewsletter: true } : {}),
  }

  const prepared = await prepareWAMessageMedia(
    { sticker: stickerBuffer, isAnimated: Boolean(isAnimated) },
    uploadOptions,
  )
  prepared.stickerMessage.isAnimated = Boolean(isAnimated)
  if (audioMsg) {
    prepared.stickerMessage.audioMessage = audioMsg
  }

  const payload = {
    __proto__: prepared,
    audioStickerMessage: { message: prepared },
    ...(isNewsletter ? {} : { messageContextInfo: { messageSecret: randomBytes(32) } }),
  }

  const messageId = await sock.relayMessage(
    targetChat,
    payload,
    isNewsletter ? { additionalAttributes: { type: 'media' } } : {},
  )
  return { messageId, status: 'sent' }
}

// ═══════════════════════════════════════════
//  COMANDO PRINCIPAL
// ═══════════════════════════════════════════
export default {
  command: ['s2', 'stickeraudio', 'saudio', 'stiker'],
  category: 'sticker',
  run: async ({ msg, sock, args }) => {
    const reply = (text) => msg.reply(text)
    const quoted = msg.quoted ? msg.quoted : msg

    try {
      const mtype = quoted.mtype || ''

      // Verificar que sea un mensaje multimedia válido
      const validTypes = ['videoMessage', 'audioMessage', 'imageMessage', 'stickerMessage']
      if (!validTypes.includes(mtype)) {
        return reply(
          '《✧》 Responde a un *video, audio, imagen o sticker* para crear un sticker con sonido.\n\n' +
          `_Los videos se limitan a ${MAX_WEBP_SECONDS} segundos._`
        )
      }

      reply('《⏳》 Procesando sticker con audio...')

      // Descargar el archivo
      const buffer = await quoted.download()
      if (!buffer || buffer.length === 0) {
        return reply('《✧》 No se pudo descargar el archivo. Intenta de nuevo.')
      }

      // Determinar el tipo de contenido
      let kind = 'image'
      let ext = 'jpg'
      let fallbackSeconds = 5

      if (mtype === 'videoMessage') {
        kind = 'video'
        ext = 'mp4'
        fallbackSeconds = quoted.seconds || MAX_WEBP_SECONDS
      } else if (mtype === 'audioMessage') {
        kind = 'video' // Se trata como video para poder adjuntar el audio
        ext = quoted.mimetype?.includes('ogg') ? 'ogg' : 'mp3'
        fallbackSeconds = quoted.seconds || 10
      } else if (mtype === 'stickerMessage') {
        kind = 'sticker'
        ext = 'webp'
      }

      // Personalización del pack
      const packname = args.join(' ') || 'Sticker Audio'
      const author = 'Bot'
      const emojis = ['🔊']

      // Construir el sticker webp
      const stickerBuffer = await buildSticker(buffer, kind, packname, author, emojis)

      if (!stickerBuffer || stickerBuffer.length === 0) {
        return reply('《✧》 Error al generar el sticker webp.')
      }

      // Verificar si es animado
      const isAnimated = kind === 'video' || (kind === 'sticker' && isAnimatedWebp(buffer))

      // Construir el audio embebido si aplica
      let audioMsg = null
      if (kind === 'video' || mtype === 'audioMessage') {
        try {
          audioMsg = await buildAudioMessageFromBuffer(
            sock,
            buffer,
            ext,
            fallbackSeconds,
            msg.chat
          )
        } catch (audioErr) {
          console.warn('No se pudo construir el audio:', audioErr.message)
          // Si falla el audio, continuamos con sticker normal
        }
      }

      // Enviar el sticker (con audio si se pudo construir)
      const result = await sendAudioSticker(
        sock,
        msg.chat,
        stickerBuffer,
        isAnimated,
        audioMsg
      )

      if (result?.status === 'error') {
        return reply(
          `《✧》 WhatsApp rechazó el sticker.\n_Código: ${result.code || 'desconocido'}_`
        )
      }

    } catch (e) {
      console.error('Error en s2:', e)
      reply(`《✧》 Ocurrió un error: ${e.message}`)
    }
  }
}