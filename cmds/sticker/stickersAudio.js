import fs from "fs/promises"
import path from "path"
import os from "os"
import { fileURLToPath } from 'url'
import { exec } from 'child_process'
import { promisify } from 'util'

const execAsync = promisify(exec)
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Configuración básica
const TMP_DIR = os.tmpdir()

export default {
  command: ["s2"],
  category: "sticker",
  run: async ({ msg, sock }) => {
    const reply = (text) => msg.reply(text)
    const quoted = msg.quoted ? msg.quoted : null

    try {
      // 1. Validar respuesta
      if (!quoted) {
        return reply("《》 Responde a un video (para sticker) o a un audio (para nota de voz).")
      }

      const mtype = quoted.mtype || (quoted.message ? Object.keys(quoted.message)[0] : '')
      const isVideo = mtype === 'videoMessage' || mtype === 'gifMessage'
      const isAudio = mtype === 'audioMessage'

      if (!isVideo && !isAudio) {
        return reply("《✧》 Por favor responde solo a un video o a un audio.")
      }

      await reply("《》 Procesando...")

      // Descargar el archivo
      const stream = await quoted.download()
      const ext = isVideo ? 'mp4' : 'mp3'
      const inputPath = path.join(TMP_DIR, `temp_${Date.now()}.${ext}`)
      
      await fs.writeFile(inputPath, stream)

      if (isVideo) {
        // CASO 1: Es Video -> Convertir a Sticker Animado
        const outputPath = path.join(TMP_DIR, `sticker_${Date.now()}.webp`)
        
        // Comando FFmpeg MEJORADO para stickers completos y centrados
        const ffmpegCommand = `ffmpeg -y -i "${inputPath}" -t 10 -vf "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,fps=15,format=rgba" -c:v libwebp -lossless 0 -compression_level 6 -q:v 50 -loop 0 -preset picture -an -vsync 0 "${outputPath}" 2>&1`

        try {
          await execAsync(ffmpegCommand)
          
          if (await fs.access(outputPath).then(() => true).catch(() => false)) {
            const stickerBuffer = await fs.readFile(outputPath)
            
            await sock.sendMessage(msg.chat, {
              sticker: stickerBuffer,
              mimetype: 'image/webp',
              packname: 'Sticker Bot',
              author: 'Mejorado'
            }, { quoted: msg })
            
            await reply("《✅》 Sticker animado creado ¡completo y centrado!")
          } else {
            throw new Error("FFmpeg no generó el archivo")
          }
        } catch (err) {
          console.error("Error en FFmpeg:", err)
          await reply("《⚠️》 No pude convertirlo a sticker. Te envío el video original.")
          await sock.sendMessage(msg.chat, { 
            video: stream, 
            caption: "Video original (no se pudo convertir a sticker)" 
          }, { quoted: msg })
        } finally {
          // Limpieza de archivos temporales
          try { await fs.unlink(inputPath) } catch {}
          try { await fs.unlink(outputPath) } catch {}
        }

      } else if (isAudio) {
        // CASO 2: Es Audio -> Enviar como Nota de Voz (PTT)
        await sock.sendMessage(msg.chat, {
          audio: stream,
          mimetype: 'audio/mp4',
          ptt: true
        }, { quoted: msg })
        
        await reply("《✅》 Audio enviado como nota de voz.")
        
        // Limpieza
        try { await fs.unlink(inputPath) } catch {}
      }

    } catch (e) {
      console.error("Error crítico:", e)
      reply("《》 Ocurrió un error. Verifica que tengas FFmpeg instalado.")
    }
  }
}