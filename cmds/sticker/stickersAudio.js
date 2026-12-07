import fs from 'fs/promises'
import path from 'path'
import os from 'os'
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'url'
import { prepareWAMessageMedia, proto } from 'baileys'

const execFileAsync = promisify(execFile)
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const TMP_DIR = os.tmpdir()
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg'
const MAX_WEBP_SECONDS = 10
const MAX_WEBP_BYTES = 880 * 1024

/* ============================================================
   1) PARCHEO PROTOBUF (LA PIEZA QUE HACÍA FALTA PARA EL AUDIO)
   Sin esto, WhatsApp recibe el sticker PERO mudo.
   ============================================================ */
function patchProto() {
  const M = proto?.Message
  if (!M || M.__audioStickerPatched) return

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
      const prev = M.StickerMessage.fromObject
      M.StickerMessage.fromObject = function (object) {
        const msg = prev.call(this, object)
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
      if (Object.prototype.hasOwnProperty.call(message, 'stickerMessage')) delete message.stickerMessage
      if (Object.prototype.hasOwnProperty.call(message, 'audioStickerMessage')) delete message.audioStickerMessage
    }
    const w = prevMessageEncode.call(this, message, writer)
    if (asm && M.FutureProofMessage) {
      message.audioStickerMessage = asm
      M.FutureProofMessage.encode(asm, w.uint32(1074).fork()).ldelim()
    }
    return w
  }

  if (typeof M.fromObject === 'function') {
    const prev = M.fromObject
    M.fromObject = function (object) {
      const msg = prev.call(this, object)
      if (object?.audioStickerMessage) {
        const inner = object.audioStickerMessage.message || object.audioStickerMessage
        if (inner?.stickerMessage && object.audioStickerMessage.message?.stickerMessage?.audioMessage) {
          inner.stickerMessage.audioMessage = object.audioStickerMessage.message.stickerMessage.audioMessage
        }
        msg.audioStickerMessage = { message: inner }
        delete msg.stickerMessage
        if (inner) Object.setPrototypeOf(msg, inner)
      }
      return msg
    }
  }

  M.__audioStickerPatched = true
}
patchProto()

/* ============================================================
   2) UTILIDADES
   ============================================================ */
function tmpFile(prefix, ext) {
  return path.join(TMP_DIR, `${prefix}_${randomBytes(6).toString('hex')}.${ext}`)
}

function parseFfmpegDuration(stderrText) {
  const matches = [...String(stderrText || '').matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)]
  if (!matches.length) return 0
  const last = matches[matches.length - 1]
  const s = Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])
  return Number.isFinite(s) ? s : 0
}

function generateWaveform(seedBuf, length = 64) {
  const wf = Buffer.alloc(length)
  for (let i = 0; i < length; i++) {
    const b = seedBuf && seedBuf.length ? seedBuf[(i * 19 + 7) % seedBuf.length] : i * 11
    wf[i] = 18 + (b % 76)
  }
  return wf
}

// EXIF sin depender de node-webpmux (fallback manual RIFF)
function buildExifPayload(packname, author, emojis = ['🔊']) {
  const json = {
    'sticker-pack-id': 'com.bot.audiosticker',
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

function isWebp(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 16 &&
    buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'
}

function injectExifRiff(webpBuffer, exifData) {
  if (!isWebp(webpBuffer)) return webpBuffer
  const chunks = []
  let offset = 12, hasVp8x = false, isAnim = false
  while (offset + 8 <= webpBuffer.length) {
    const id = webpBuffer.toString('ascii', offset, offset + 4)
    const size = webpBuffer.readUInt32LE(offset + 4)
    const padded = size + (size % 2)
    const end = Math.min(webpBuffer.length, offset + 8 + padded)
    const raw = Buffer.from(webpBuffer.subarray(offset, end))
    if (id === 'VP8X') hasVp8x = true
    if (id === 'ANIM' || id === 'ANMF') isAnim = true
    if (id !== 'EXIF') chunks.push({ id, raw })
    offset = end
  }
  if (!hasVp8x) {
    const vp8x = Buffer.alloc(18)
    vp8x.write('VP8X', 0, 4, 'ascii'); vp8x.writeUInt32LE(10, 4)
    vp8x[8] = 0x18; vp8x.writeUIntLE(511, 12, 3); vp8x.writeUIntLE(511, 15, 3)
    chunks.unshift({ id: 'VP8X', raw: vp8x })
  } else {
    const v = chunks.find(c => c.id === 'VP8X')
    if (v && v.raw.length >= 18) { v.raw[8] |= 0x08; if (isAnim) v.raw[8] |= 0x02 }
  }
  const pad = exifData.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0)
  const hdr = Buffer.alloc(8)
  hdr.write('EXIF', 0, 4, 'ascii'); hdr.writeUInt32LE(exifData.length, 4)
  chunks.push({ id: 'EXIF', raw: Buffer.concat([hdr, exifData, pad]) })
  const body = Buffer.concat(chunks.map(c => c.raw))
  const head = Buffer.alloc(12)
  head.write('RIFF', 0, 4, 'ascii'); head.writeUInt32LE(body.length + 4, 4); head.write('WEBP', 8, 4, 'ascii')
  return Buffer.concat([head, body])
}

async function addExif(webpBuffer, packname, author) {
  const exifData = buildExifPayload(packname, author)
  try {
    const m = await import('node-webpmux').catch(() => null)
    const Img = m?.default?.Image || m?.Image || m?.default
    if (Img) {
      const img = new Img()
      await img.load(webpBuffer)
      img.exif = exifData
      const out = await img.save(null)
      if (Buffer.isBuffer(out) && out.length) return out
    }
  } catch {}
  return injectExifRiff(webpBuffer, exifData)
}

/* ============================================================
   3) VIDEO -> WEBP ANIMADO (CENTRADO + COMPLETO, como ya te gusta)
   Empieza en 15fps/q50 (calidad alta) y baja solo si pesa > 880KB
   ============================================================ */
async function videoToWebp(buffer) {
  const inPath = tmpFile('av_in', 'mp4')
  const outPath = tmpFile('av_out', 'webp')
  const attempt = async (fps, q) => {
    await execFileAsync(FFMPEG, [
      '-y', '-i', inPath, '-t', String(MAX_WEBP_SECONDS),
      '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
      '-c:v', 'libwebp', '-lossless', '0', '-compression_level', '6',
      '-q:v', String(q), '-loop', '0', '-preset', 'picture', '-an', '-vsync', '0',
      outPath,
    ])
    return fs.readFile(outPath)
  }
  try {
    await fs.writeFile(inPath, buffer)
    const profiles = [[15, 50], [10, 50], [8, 36], [6, 24], [5, 16]]
    let webp = null
    for (const [fps, q] of profiles) {
      webp = await attempt(fps, q)
      if (webp.length <= MAX_WEBP_BYTES) break
    }
    return webp
  } finally {
    await fs.unlink(inPath).catch(() => {})
    await fs.unlink(outPath).catch(() => {})
  }
}

/* ============================================================
   4) AUDIO DEL VIDEO -> OGG/OPUS (sincronizado a 10s)
   ============================================================ */
async function extractAudio(buffer) {
  const inPath = tmpFile('au_in', 'mp4')
  const outPath = tmpFile('au_out', 'ogg')
  try {
    await fs.writeFile(inPath, buffer)
    const { stderr } = await execFileAsync(FFMPEG, [
      '-y', '-i', inPath, '-vn', '-map', '0:a:0?',
      '-t', String(MAX_WEBP_SECONDS),
      '-af', 'aresample=48000:async=1:first_pts=0',
      '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', '-compression_level', '10',
      '-ac', '1', '-ar', '48000', '-application', 'audio',
      '-avoid_negative_ts', 'make_zero', '-f', 'ogg', outPath,
    ])
    const ogg = await fs.readFile(outPath)
    if (!ogg || ogg.length < 200) throw new Error('El video no tiene pista de audio.')
    return { ogg, seconds: parseFfmpegDuration(stderr) }
  } finally {
    await fs.unlink(inPath).catch(() => {})
    await fs.unlink(outPath).catch(() => {})
  }
}

/* ============================================================
   5) ENVÍO DEL AUDIO STICKER (usa el proto parcheado)
   ============================================================ */
async function sendAudioSticker(sock, chat, stickerBuf, audioBuf, audioSeconds) {
  const upload = { upload: sock.waUploadToServer }

  const { audioMessage } = await prepareWAMessageMedia(
    { audio: audioBuf, mimetype: 'audio/ogg; codecs=opus', ptt: true }, upload
  )
  audioMessage.seconds = Math.max(1, Math.min(MAX_WEBP_SECONDS, Math.round(audioSeconds || 5)))
  audioMessage.ptt = true
  audioMessage.mimetype = 'audio/ogg; codecs=opus'
  if (!audioMessage.waveform || !audioMessage.waveform.length) {
    audioMessage.waveform = generateWaveform(audioBuf)
  }

  const prepared = await prepareWAMessageMedia(
    { sticker: stickerBuf, isAnimated: true }, upload
  )
  prepared.stickerMessage.isAnimated = true
  prepared.stickerMessage.audioMessage = audioMessage // <-- gracias al patch, esto SÍ se serializa

  const payload = {
    __proto__: prepared,
    audioStickerMessage: { message: prepared },
    messageContextInfo: { messageSecret: randomBytes(32) },
  }

  return sock.relayMessage(chat, payload, {})
}

/* ============================================================
   6) COMANDO
   ============================================================ */
export default {
  command: ['s2'],
  category: 'sticker',
  run: async ({ msg, sock }) => {
    const reply = (t) => msg.reply(t)
    const quoted = msg.quoted || null
    let cleanup = []

    try {
      if (!quoted) return reply('《✧》 Responde a un VIDEO para crear un sticker con audio.')

      const mtype = quoted.mtype || (quoted.message ? Object.keys(quoted.message)[0] : '')
      const isVideo = mtype === 'videoMessage' || mtype === 'gifMessage'
      if (!isVideo) return reply('《✧》 Solo funciona respondiendo a un VIDEO (con sonido).')

      await reply('《⏳》 Creando sticker con audio...')

      const stream = await quoted.download()
      const inPath = tmpFile('src', 'mp4')
      cleanup.push(inPath)
      await fs.writeFile(inPath, stream)

      // Video -> WebP (completo/centrado)
      const rawWebp = await videoToWebp(stream)
      const stickerBuf = await addExif(rawWebp, 'Sticker Audio', '10s')

      // Audio del mismo video
      const { ogg, seconds } = await extractAudio(stream)

      // Enviar fundidos
      await sendAudioSticker(sock, msg.chat, stickerBuf, ogg, seconds)

      await reply('《✅》 ¡Sticker con audio listo! Tócalo para escuchar.')
    } catch (e) {
      console.error('[s2]', e)
      const msgErr = String(e?.message || '')
      if (msgErr.includes('ffmpeg') || msgErr.includes('ENOENT')) {
        return reply('《❌》 Falta FFmpeg en el servidor. Instala: `sudo apt install ffmpeg -y`')
      }
      if (msgErr.includes('no tiene pista') || msgErr.includes('vacía')) {
        return reply('《❌》 Ese video no tiene audio para incrustar.')
      }
      reply('《❌》 Error al procesar. Revisa la consola del bot.')
    } finally {
      for (const f of cleanup) await fs.unlink(f).catch(() => {})
    }
  },
}