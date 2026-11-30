import ytsearch from "yt-search"
import { getBuffer } from "#serialize"
import fetch from "node-fetch"

export default {
  command: ["play", "mp3", "ytmp3", "ytaudio", "playaudio"],
  category: "downloader",
  run: async ({ msg, sock, args }) => {

    try {
      if (!args[0]) {
        return msg.reply("《✧》Por favor, menciona el nombre o URL del video que deseas descargar")
      }

      const text = args.join(" ")

      // 1. Buscar el video para obtener su URL de YouTube
      const searchResult = await ytsearch(text)
      if (!searchResult.videos || !searchResult.videos.length) {
        return msg.reply("《✧》 No se encontró información del video.")
      }
      const videoUrl = searchResult.videos[0].url

      // 2. Construir la URL de la API correctamente
      // La API espera 'url' como parámetro, no 'query', y la estructura de respuesta usa 'data'
      const dlEndpoint = `${api.url}/dl/ytmp3?url=${encodeURIComponent(videoUrl)}&key=${api.key}`
      
      const resDl = await fetch(dlEndpoint).then(r => r.json())

      // 3. Validar la respuesta ajustada a la estructura real de la API
      // Tu API devuelve: { status: true, data: { ... } }
      if (!resDl?.status || !resDl?.data || !resDl?.data?.dl) {
        console.error("Error en respuesta API:", resDl) // Para depuración en consola
        return msg.reply("《✧》 No se pudo descargar el *audio*, intenta más tarde.")
      }

      // 4. Extraer los datos desde 'data' en lugar de 'result'
      const { title, author, duration, thumbnail, dl } = resDl.data
      
      const vistas = "N/A" // Esta API específica no parece devolver 'views' en el ejemplo, así que lo ponemos fijo o lo quitamos
      const canal = author || "Desconocido"
      
      // Obtener miniatura
      let thumbBuffer
      try {
        thumbBuffer = await getBuffer(thumbnail)
      } catch (e) {
        thumbBuffer = null // Si falla la imagen, continuamos sin ella
      }

      const caption = `【 ✿ 】 _\`୨୧ Download\` ───── *${title}*_

> _✐ \`Canal\` ── ${canal}_
> _ⴵ \`Duración\` ── ${duration || ''}_
> _ \`Enlace\` ── ${videoUrl}_

> _──  ִ    ۟  *¡Enviando audio, por favor espera!*_`

      // Enviar mensaje con la miniatura si se pudo cargar
      if (thumbBuffer) {
        await sock.sendMessage(msg.chat, { image: thumbBuffer, caption }, { quoted: msg })
      } else {
        await sock.sendMessage(msg.chat, { text: caption }, { quoted: msg })
      }

      // Descargar el audio
      const audioBuffer = await getBuffer(dl)
      
      if (!audioBuffer || audioBuffer.length === 0) {
        return msg.reply("《✧》 Error al procesar el archivo de audio.")
      }

      const mensaje = {
        audio: audioBuffer,
        mimetype: 'audio/mpeg', // Aunque sea m4a, muchos bots funcionan bien forzando mpeg o usando el mime real
        fileName: `${title}.mp3`,
        ptt: false
      }

      await sock.sendMessage(msg.chat, mensaje, { quoted: msg })

    } catch (e) {
      console.error(e)
      await msg.reply("《✧》 Ocurrió un error inesperado. Intenta de nuevo.")
    }
  }
}