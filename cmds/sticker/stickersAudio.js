import fs from "fs"
import path from "path"
import os from "os" // Importamos 'os' para manejar carpetas temporales
import { exec } from "child_process"
import { fileURLToPath } from 'url' // Necesario para usar __dirname en ES Modules

// Recreamos __dirname para módulos ES
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export default {
  command: ["s2"],
  category: "sticker",
  run: async ({ msg, sock }) => {
    const reply = (text) => msg.reply(text)
    const quoted = msg.quoted ? msg.quoted : null

    try {
      // 1. Validación más robusta del mensaje citado
      const isVideo = quoted?.mtype === 'videoMessage' || quoted?.message?.videoMessage;
      const isAudio = quoted?.mtype === 'audioMessage' || quoted?.message?.audioMessage;

      if (!quoted || (!isVideo && !isAudio)) {
        return reply("《✧》 Responde a un audio o video para convertirlo en sticker.\n\n_El sticker durará máximo 10 segundos._")
      }

      await reply("《⏳》 Convirtiendo a sticker...")

      const stream = await quoted.download()
      
      // 2. Usamos la carpeta temporal del sistema (os.tmpdir()) para evitar errores si la carpeta '../tmp' no existe
      const extension = isAudio ? "mp3" : "mp4"
      const tempInput = path.join(os.tmpdir(), `temp_${Date.now()}.${extension}`)
      const tempOutput = path.join(os.tmpdir(), `sticker_${Date.now()}.webp`)

      await fs.promises.writeFile(tempInput, stream)

      // 3. Comando FFmpeg corregido para crear WebP animados (Sin audio, formato estándar de WhatsApp)
      // Escala a máximo 512x512 manteniendo proporción, añade fondo transparente y elimina el audio (-an)
      const ffmpegCommand = `ffmpeg -y -i "${tempInput}" -t 10 -vf "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,fps=15" -c:v libwebp -lossless 0 -compression_level 6 -q:v 50 -loop 0 -preset default -an -vsync 0 "${tempOutput}"`

      await new Promise((resolve, reject) => {
        exec(ffmpegCommand, (err, stdout, stderr) => {
          if (err) {
            console.error("Error FFmpeg:", stderr) // Logueamos el error de FFmpeg para depurar
            reject(err)
          } else {
            resolve()
          }
        })
      })

      if (!fs.existsSync(tempOutput)) {
        return reply("《✧》 Error al procesar el archivo.")
      }

      const stickerBuffer = fs.readFileSync(tempOutput)

      await sock.sendMessage(msg.chat, {
        sticker: stickerBuffer,
        mimetype: "image/webp",
        packname: "Sticker Audio",
        author: "10s"
      }, { quoted: msg })

    } catch (e) {
      console.error("Error general:", e)
      reply("《✧》 Ocurrió un error al crear el sticker. Verifica que el video/audio no sea muy pesado.")
    } finally {
      // 4. Limpieza segura de archivos temporales
      try {
        if (fs.existsSync(tempInput)) fs.unlinkSync(tempInput)
        if (fs.existsSync(tempOutput)) fs.unlinkSync(tempOutput)
      } catch (cleanupError) {
        console.error("Error limpiando temporales:", cleanupError)
      }
    }
  }
}