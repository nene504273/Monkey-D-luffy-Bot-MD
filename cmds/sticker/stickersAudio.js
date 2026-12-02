import fs from "fs"
import path from "path"
import { exec } from "child_process"

export default {
  command: ["s2"],
  category: "sticker",
  run: async ({ msg, sock }) => {
    
    const reply = (text) => msg.reply(text)
    const quoted = msg.quoted ? msg.quoted : null

    try {
      if (!quoted || (quoted.mtype !== "audioMessage" && quoted.mtype !== "videoMessage")) {
        return reply("《✧》 Responde a un audio o video para convertirlo en sticker.\n\n_El sticker durará máximo 10 segundos._")
      }

      reply("《⏳》 Convirtiendo a sticker con audio (10s)...")

      const stream = await quoted.download()
      const tempInput = path.join(__dirname, "../tmp", `temp_${Date.now()}.${quoted.mtype === "audioMessage" ? "mp3" : "mp4"}`)
      const tempOutput = path.join(__dirname, "../tmp", `sticker_${Date.now()}.webp`)
      
      await fs.promises.writeFile(tempInput, stream)

      const ffmpegCommand = `ffmpeg -y -i "${tempInput}" -ss 00:00:00 -t 00:00:10 -vf "scale=512:-1,fps=15" -c:v libvpx-vp9 -b:v 0 -crf 30 -c:a libopus -loop 0 "${tempOutput}"`

      await new Promise((resolve, reject) => {
        exec(ffmpegCommand, (err) => {
          if (err) reject(err)
          else resolve()
        })
      })

      if (!fs.existsSync(tempOutput)) {
        return reply("《✧》 Error al procesar. Asegúrate de que FFmpeg esté instalado.")
      }

      const stickerBuffer = fs.readFileSync(tempOutput)
      
      await sock.sendMessage(msg.chat, {
        sticker: stickerBuffer,
        mimetype: "image/webp",
        packname: "Sticker Audio",
        author: "10s"
      }, { quoted: msg })

      fs.unlinkSync(tempInput)
      fs.unlinkSync(tempOutput)

    } catch (e) {
      console.error(e)
      reply("《✧》 Ocurrió un error. Revisa que FFmpeg esté instalado en el servidor.")
    }
  }
}