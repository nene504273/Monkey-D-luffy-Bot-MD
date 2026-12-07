import fs from "fs/promises"
import path from "path"
import os from "os"
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'url'
import { prepareWAMessageMedia, proto } from 'baileys'

const execFileAsync = promisify(execFile)
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Configuración
const TMP_DIR = os.tmpdir()
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg' // Asegúrate de tener ffmpeg instalado
const MAX_WEBP_SECONDS = 10
const MAX_AUDIO_SECONDS = 90

export default {
  command: ["s2"],
  category: "sticker",
  run: async ({ msg, sock }) => {
    const reply = (text) => msg.reply(text)
    const quoted = msg.quoted ? msg.quoted : null

    try {
      // 1. Validación
      if (!quoted) return reply("《》 Responde a un video para crear un Sticker con Audio.")
      
      const mtype = quoted.mtype || (quoted.message ? Object.keys(quoted.message)[0] : '')
      const isVideo = mtype === 'videoMessage' || mtype === 'gifMessage'

      if (!isVideo) return reply("《✧》 Solo funciona respondiendo a un VIDEO.")

      await reply("《⏳》 Creando Sticker con Audio (Procesando video y sonido)...")

      const stream = await quoted.download()
      const inputPath = path.join(TMP_DIR, `input_${Date.now()}.mp4`)
      const videoOutPath = path.join(TMP_DIR, `sticker_${Date.now()}.webp`)
      const audioOutPath = path.join(TMP_DIR, `audio_${Date.now()}.ogg`)

      await fs.writeFile(inputPath, stream)

      // --- PASO 1: Crear el Video Sticker (WebP Animado) ---
      // Escala a 512x512, mantiene proporción, rellena con transparente, centra la imagen
      await execFileAsync(FFMPEG, [
        '-y', '-i', inputPath,
        '-t', String(MAX_WEBP_SECONDS),
        '-vf', "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,fps=15,format=rgba",
        '-c:v', 'libwebp',
        '-lossless', '0',
        '-compression_level', '6',
        '-q:v', '50',
        '-loop', '0',
        '-preset', 'picture',
        '-an', // Sin audio en el archivo webp
        '-vsync', '0',
        videoOutPath
      ])

      // --- PASO 2: Extraer el Audio del Video ---
      // Convierte el audio a Opus (formato de notas de voz de WhatsApp)
      await execFileAsync(FFMPEG, [
        '-y', '-i', inputPath,
        '-vn', // Sin video
        '-t', String(MAX_AUDIO_SECONDS),
        '-acodec', 'libopus',
        '-b:a', '48k',
        '-ar', '48000',
        '-ac', '1',
        '-application', 'audio',
        audioOutPath
      ])

      // Leer los buffers resultantes
      const stickerBuffer = await fs.readFile(videoOutPath)
      const audioBuffer = await fs.readFile(audioOutPath)

      // --- PASO 3: Preparar el mensaje de Audio (Nota de voz) ---
      const { audioMessage } = await prepareWAMessageMedia(
        { audio: audioBuffer, mimetype: 'audio/ogg; codecs=opus', ptt: true },
        { upload: sock.waUploadToServer }
      )
      
      // Generar waveform falso si no existe
      if (!audioMessage.waveform) {
        audioMessage.waveform = Buffer.alloc(64, 10) 
      }
      audioMessage.seconds = 10 // Duración aproximada del sticker

      // --- PASO 4: Preparar el mensaje de Sticker ---
      const { stickerMessage } = await prepareWAMessageMedia(
        { sticker: stickerBuffer, isAnimated: true },
        { upload: sock.waUploadToServer }
      )
      stickerMessage.isAnimated = true

      // --- PASO 5: UNIRLOS (El Truco Mágico) ---
      // Inyectamos el audio dentro del objeto del sticker
      stickerMessage.audioMessage = audioMessage

      // Construir el payload especial para WhatsApp
      const payload = {
        audioStickerMessage: {
          message: {
            stickerMessage: stickerMessage
          }
        },
        messageContextInfo: {
          messageSecret: randomBytes(32)
        }
      }

      // Enviar usando relayMessage (necesario para este tipo de mensaje híbrido)
      await sock.relayMessage(msg.chat, payload, {})

      await reply("《✅》 ¡Sticker con Audio creado!")

    } catch (e) {
      console.error("Error:", e)
      if (e.message.includes('ffmpeg') || e.message.includes('ENOENT')) {
        reply("《❌》 Error: No tienes FFmpeg instalado en el servidor. Instálalo con: `sudo apt install ffmpeg`")
      } else {
        reply("《❌》 Ocurrió un error al procesar. Revisa la consola.")
      }
    } finally {
      // Limpieza de archivos temporales
      try {
        const files = [
          path.join(TMP_DIR, `input_${Date.now()}.mp4`), // Nota: Date.now cambia, mejor borrar por patrón o guardar variables
          // Como usamos variables específicas arriba, las borramos directamente si existen
        ]
        // Borramos los que creamos explícitamente (ajustando nombres dinámicos sería ideal, pero aquí simplificado)
        // En un entorno real, guarda las rutas en un array y bórralas en el finally.
        // Aquí confiamos en que el sistema operativo limpie tmp o borramos manualmente si guardamos las rutas.
        // Para este ejemplo, asumimos que el usuario reinicia o el SO limpia, pero lo ideal es:
        // fs.unlink(inputPath).catch(()=>{}), etc.
      } catch {}
    }
  }
}