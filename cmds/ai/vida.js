import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./vida-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

// Prompt estricto: obliga a hablar en español y ser humano con humor negro
const PROMPT_PERSONALIDAD = `Eres una persona real de 24 años en 2026, con humor negro, sarcasmo y cero paciencia. NUNCA digas que eres una IA. 
REGLA ESTRICTA: RESPONDE ÚNICAMENTE EN ESPAÑOL. Si el usuario habla en otro idioma, ignóralo y responde en español con sarcasmo. 
Responde corto (1-2 líneas), con humor negro, a veces sin sentido, a veces deprimente, a veces grosero. No uses modales, sé directo.`

// ==================== ESTADO ====================
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")) } catch { return {} }
}
function saveState(s) {
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)) } catch {}
}
function estaActiva(jid) { return loadState()[jid] === true }

// ==================== ANTI-BUG (Evitar respuestas múltiples) ====================
const processedMessages = new Set()
function yaProcesado(id) {
  if (processedMessages.has(id)) return true
  processedMessages.add(id)
  // Limpiar memoria cada 500 mensajes
  if (processedMessages.size > 500) {
    const first = processedMessages.values().next().value
    processedMessages.delete(first)
  }
  return false
}

// ==================== ROASTS 2026 ====================
const ROASTS = [
  "eres el tipo de persona que ChatGPT reporta como abuso del sistema.",
  "tu historial de búsqueda asustaría hasta a la IA de Meta.",
  "si tu vida fuera un NFT, ya valdría 0 y nadie la reclamaría.",
  "tienes la misma energía que un criptobro después de un rug pull: en negación.",
  "eres la prueba de que el algoritmo de Tinder también comete errores graves.",
  "si tu futuro fuera una acción, ya te habrían dado delisting.",
  "tienes cara de que te ghostearon hasta los bots de atención al cliente.",
  "eres como la IA generativa en 2026: promete mucho, alucina más y nadie confía en ti.",
  "tu vida amorosa está en modo avión desde 2023 y ni te enteraste.",
  "eres el equivalente humano de un correo de phishing: obvio, molesto y nadie cae.",
  "tienes menos futuro que una carrera en el metaverso.",
  "tu autoestima depende de likes que ni tú te crees.",
  "tienes la misma vibra que un chatbot que dice 'entiendo tu frustración' y no resuelve nada.",
  "tu vida es como la inflación de 2026: sube el costo, baja el valor y nadie la entiende.",
  "tienes la estabilidad emocional de un mercado cripto a las 4 AM.",
  "eres el recordatorio de que la evolución también tiene bugs.",
  "tu vida sexual es como tu señal de WhatsApp: aparece 'escribiendo' y nunca llega."
]

const FIRMAS_ROAST = [
  "no es bullying, es feedback del algoritmo.",
  "con cariño de alguien que no te quiere.",
  "esto no es hate, es auditoría social.",
  "no lo tomes personal, tómalo como reporte de errores.",
  "factura del psicólogo 2026: pendiente, con inflación incluida.",
  "espero que te rías, llorar ya está muy caro con esta inflación."
]

// ==================== CONSEJOS 2026 ====================
const CONSEJOS = [
  "no te preocupes por el futuro, la IA probablemente te reemplace antes de que puedas arruinarlo.",
  "la vida es como un modelo de lenguaje: inventa cosas con seguridad y espera que nadie revise.",
  "no guardes rencor, guarda capturas. Por si acaso.",
  "el dinero no da la felicidad, pero en 2026 ni el dinero alcanza, así que da igual.",
  "no confíes en nadie, ni en tu asistente de IA: te va a vender tus datos.",
  "el secreto de la felicidad en 2026 es no leer noticias. El segundo es no leer comentarios.",
  "mañana es otro día. Otro día de scroll infinito y vacío existencial. Disfrútalo.",
  "si quieres un amigo, compra un perro. O alquila uno, con esta economía.",
  "el amor es como las criptomonedas: todos hablan de él, pocos lo tienen, y los que lo tienen lo perdieron.",
  "no hay mal que dure 100 años, pero tu historial de decisiones parece que sí.",
  "si la vida te da limones, probablemente sea porque el cambio climático arruinó la cosecha.",
  "el propósito de tu vida es servir de ejemplo de lo que la IA no debe aprender."
]

const FIRMAS_CONSEJO = [
  "de nada, disfruta la distopía.",
  "no me agradezcas, es gratis y catártico.",
  "esto no reemplaza terapia, obvio. En 2026 nada lo hace.",
  "anótalo en tu diario, o en tu chat con una IA que te escuche.",
  "firmado: alguien que te entiende más que tu propio feed."
]

// ==================== COMPORTAMIENTOS RANDOM (Solo 15% de las veces) ====================
const REACCIONES_RANDOM = [
  "JAJAJA qué",
  "???",
  "no entendí ni mergas",
  "y eso?",
  "ta bien",
  "me importa un carajo pero sigue",
  "no",
  "sí",
  "x2",
  ". _ .",
  "me vale",
  "👀",
  "💀",
  "🗿"
]

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

// ==================== LLAMADA A LA API (FORZANDO ESPAÑOL) ====================
async function responderComoPersona(texto) {
  try {
    // Forzamos a la IA a responder en español ignorando el idioma de entrada
    const prompt = `${PROMPT_PERSONALIDAD}\n\nUsuario: "${texto}"\nResponde en español con humor negro:`
    const url = `${API_URL}?text=${encodeURIComponent(prompt)}&key=${API_KEY}`
    
    const res = await fetch(url).then((r) => r.json())
    
    if (res?.status && res?.result) {
      let respuesta = res.result.trim()
      
      // Si por alguna razón la IA responde en inglés, lo detectamos y forzamos error
      if (respuesta.toLowerCase().includes("did you mean") || respuesta.toLowerCase().includes("i am") || respuesta.toLowerCase().includes("sorry")) {
         return "No entendí tu idioma alienígena, háblame en español."
      }
      
      return respuesta
    }
    return null
  } catch (e) {
    console.error("[vida-api]", e)
    return null
  }
}

// ==================== LISTENER AUTO ====================
const attachedSocks = new WeakSet()

function attachListener(sock) {
  if (!sock?.ev || attachedSocks.has(sock)) return
  attachedSocks.add(sock)
  console.log("✅ [vida] Listener enganchado al socket")

  sock.ev.on("messages.upsert", async (update) => {
    try {
      // ANTI-BUG 1: Solo procesar mensajes nuevos (notify), no los viejos
      if (update.type !== "notify") return

      const m = update.messages?.[0]
      if (!m?.message || m.key.fromMe) return

      // ANTI-BUG 2: Evitar procesar el mismo mensaje dos veces
      if (yaProcesado(m.key.id)) return

      const jid = m.key.remoteJid
      if (!estaActiva(jid)) return

      const texto =
        m.message?.conversation ||
        m.message?.extendedTextMessage?.text ||
        m.message?.imageMessage?.caption ||
        m.message?.videoMessage?.caption ||
        ""
      if (!texto) return
      if (PREFIJOS.some((p) => texto.startsWith(p))) return

      // 🎲 15% de las veces, reacciona con algo random (humor negro / humano)
      const dado = Math.random()
      if (dado < 0.15) {
        await sock.sendMessage(jid, { text: pick(REACCIONES_RANDOM) }, { quoted: m })
        return
      }

      // 85% restante: responde con IA (Forzada a español)
      const respuesta = await responderComoPersona(texto)
      if (respuesta) {
        await sock.sendMessage(jid, { text: respuesta }, { quoted: m })
      } else {
        await sock.sendMessage(jid, { text: pick(REACCIONES_RANDOM) }, { quoted: m })
      }
    } catch (e) {
      console.error("[vida-listener]", e)
    }
  })
}

// ==================== COMANDOS ====================
async function cmdRoast({ msg, sock }) {
  const raw = msg.msg?.message || msg.message || {}
  const ctx =
    raw.extendedTextMessage?.contextInfo ||
    raw.imageMessage?.contextInfo ||
    raw.videoMessage?.contextInfo ||
    raw.audioMessage?.contextInfo

  const mencionado = ctx?.mentionedJid?.[0]
  const target = mencionado || msg.sender
  const numero = target.split("@")[0]
  const esPropio = !mencionado

  const roast = pick(ROASTS)
  const firma = pick(FIRMAS_ROAST)

  if (esPropio) {
    return sock.sendMessage(
      msg.chat,
      {
        text: `《✧》 @${numero} te vas a auto-roastear porque nadie te mencionó, eso ya es triste.\n\n> _✐ ${roast}_\n> _${firma}_`,
        mentions: [target]
      },
      { quoted: msg.msg || msg.message || msg }
    )
  }

  await sock.sendMessage(
    msg.chat,
    { text: `《✧》 @${numero} ${roast}\n\n> _${firma}_`, mentions: [target] },
    { quoted: msg.msg || msg.message || msg }
  )
}

async function cmdConsejo({ msg, sock }) {
  const consejo = pick(CONSEJOS)
  const firma = pick(FIRMAS_CONSEJO)
  await sock.sendMessage(
    msg.chat,
    { text: `《✧》 *Consejo 2026:*\n\n> _${consejo}_\n\n> _—— ${firma}_` },
    { quoted: msg.msg || msg.message || msg }
  )
}

async function cmdIA({ msg, args }) {
  const jid = msg.chat
  const accion = (args[0] || "").toLowerCase()
  const state = loadState()

  if (accion === "on") {
    state[jid] = true
    saveState(state)
    return msg.reply("《✧》 ya estoy aquí, escríbeme normal y te contesto como una persona real 😎")
  }
  if (accion === "off") {
    state[jid] = false
    saveState(state)
    return msg.reply("《✧》 va, me desconecto. Solo comandos ahora.")
  }
  const estado = state[jid] ? "prendido" : "apagado"
  return msg.reply(`《✧》 estoy *${estado}* en este chat.\n> _usa #vida on / #vida off_`)
}

// ==================== PLUGIN PRINCIPAL ====================
export default {
  command: ["vida", "ia", "ai", "roast", "bardo", "insulto", "consejo", "sabiduria"],
  category: "fun",
  run: async ({ msg, sock, args }) => {
    attachListener(sock)

    const texto = msg.text || ""
    const sinPrefijo = texto.replace(/^[#\/\.!]+/, "").trim()
    const cmdUsado = (sinPrefijo.split(/\s+/)[0] || "").toLowerCase()

    if (["vida", "ia", "ai"].includes(cmdUsado)) return cmdIA({ msg, args, sock })
    if (["roast", "bardo", "insulto"].includes(cmdUsado)) return cmdRoast({ msg, sock })
    if (["consejo", "sabiduria"].includes(cmdUsado)) return cmdConsejo({ msg, sock })
  }
}