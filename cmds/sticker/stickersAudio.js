import { randomBytes } from 'node:crypto'
import { prepareWAMessageMedia } from 'baileys'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
// Importamos TUS funciones
import { 
  buildSticker, 
  buildAudioMessageFromBuffer, 
  isAnimatedWebp 
} from '../lib/audioSticker.js' // <-- Ajusta esta ruta a donde guardaste tu código

const execFileAsync = promisify(execFile)
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg'

export default {
  command: ["s2"],
  category: "sticker",
  run: async ({ msg, sock }) => {
    const reply = (text) => msg.reply(text)
    const quoted = msg.quoted ? msg.quoted : null

    try {
      const isVideo = quoted?.mtype === 'videoMessage' || quoted?.message?.videoMessage
      const isAudio = quoted?.mtype === 'audioMessage' || quoted?.message?.audioMessage

      if (!quoted || (!isVideo && !isAudio)) {
        return reply("《✧》 Responde a un audio o video para convertirlo en sticker con audio.")
      }

      await reply("《⏳》 Convirtiendo a sticker con audio...")

      // 1. Descargar el archivo a Buffer
      const stream = await quoted.download()
      const chunks = []
      for await (const chunk of stream) chunks.push(chunk)
      const buffer = Buffer.concat(chunks)

      let stickerBuffer;

      // 2. Crear la imagen del sticker
      if (isVideo) {
        // Si es video, usamos tu función normal
        stickerBuffer = await buildSticker(buffer, 'video', "Audio Sticker", "10s")
      } else {
        // SI ES SOLO AUDIO: FFmpeg fallará si intentamos sacar una imagen de un audio.
        // Creamos un fondo negro estático de 512x512 para usar como base del sticker.
        const blackImgPath = path.join(os.tmpdir(), `black_${Date.now()}.png`)
        await execFileAsync(FFMPEG, [
          '-y', '-f', 'lavfi', '-i', 'color=c=black:s=512x512:d=1', '-frames:v', '1', blackImgPath
        ])
        const blackBuffer = await fs.readFile(blackImgPath)
        await fs.unlink(blackImgPath).catch(() => {})
        
        // Pasamos la imagen negra a tu función
        stickerBuffer = await buildSticker(blackBuffer, 'image', "Audio Sticker", "10s")
      }

      const isAnimated = isAnimatedWebp(stickerBuffer)

      // 3. Crear el audio Opus
      const ext = isVideo ? 'mp4' : 'mp3'
      const audioMsg = await buildAudioMessageFromBuffer(sock, buffer, ext, 10, msg.chat)

      // 4. Preparar y enviar el mensaje con los protobufos parcheados
      const isNewsletter = String(msg.chat || '').endsWith('@newsletter')
      const uploadOptions = { 
        upload: sock.waUploadToServer, 
        ...(isNewsletter ? { jid: msg.chat, isNewsletter: true } : {}) 
      }

      const prepared = await prepareWAMessageMedia(
        { sticker: stickerBuffer, isAnimated: Boolean(isAnimated) }, 
        uploadOptions
      )
      
      prepared.stickerMessage.isAnimated = Boolean(isAnimated)
      prepared.stickerMessage.audioMessage = audioMsg

      const payload = {
        __proto__: prepared,
        audioStickerMessage: { message: prepared },
        ...(isNewsletter ? {} : { messageContextInfo: { messageSecret: randomBytes(32) } }),
      }

      await sock.relayMessage(msg.chat, payload, isNewsletter ? { additionalAttributes: { type: 'media' } } : {})

    } catch (e) {
      console.error("========= ERROR REAL EN S2 =========")
      console.error(e)
      console.error("====================================")
      // Te enviamos el error real al chat para que sepas qué pasa (quita esto en producción)
      reply(`《✧》 Error real:\n\n_${e.message}_\n\nRevisa la consola de tu servidor para más detalles.`)
    }
  }
}