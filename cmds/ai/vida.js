import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./vida-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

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

// ==================== SISTEMA ANTI-SPAM MEJORADO ====================
const cooldowns = new Map()        // Tiempo de la última respuesta del bot
const processedMessages = new Set() // IDs de mensajes ya vistos
const lastMsgTime = new Map()      // Hora del último mensaje recibido del usuario
const lastMsgContent = new Map()   // Contenido del último mensaje del usuario

// Limpieza automática de memoria cada minuto
setInterval(() => {
  const ahora = Date.now()
  // Limpiar procesados viejos
  if (processedMessages.size > 500) {
    const first = processedMessages.values().next().value
    processedMessages.delete(first)
  }
  // Limpiar cooldowns viejos (>10s sin actividad)
  for (const [jid, time] of cooldowns.entries()) {
    if (ahora - time > 10000) {
      cooldowns.delete(jid)
      lastMsgTime.delete(jid)
      lastMsgContent.delete(jid)
    }
  }
}, 60000)

function esSpam(jid, msgId, texto) {
  const ahora = Date.now()

  // 1. Si el ID del mensaje ya fue procesado -> SPAM
  if (processedMessages.has(msgId)) return true
  
  // 2. Anti-Flood Rápido: Si el usuario envía otro mensaje en menos de 0.8 segundos
  if (lastMsgTime.has(jid)) {
    if (ahora - lastMsgTime.get(jid) < 800) {
      processedMessages.add(msgId) // Marcamos como visto para no procesarlo luego
      return true
    }
  }

  // 3. Cooldown del Bot: Si el bot respondió hace menos de 3 segundos en este chat
  if (cooldowns.has(jid) && (ahora - cooldowns.get(jid) < 3000)) {
    processedMessages.add(msgId)
    return true
  }

  // 4. Mensaje Repetido Idéntico: Si envió exactamente lo mismo que el anterior
  if (lastMsgContent.has(jid) && lastMsgContent.get(jid) === texto) {
    processedMessages.add(msgId)
    return true
  }

  // Si pasa todos los filtros, actualizamos registros y permitimos el mensaje
  processedMessages.add(msgId)
  lastMsgTime.set(jid, ahora)
  lastMsgContent.set(jid, texto)
  cooldowns.set(jid, ahora) // Iniciamos cooldown para la próxima respuesta
  
  return false
}

// ==================== DETECTOR DE EMOJIS ====================
function esSoloEmoji(texto) {
  return /^[\p{Emoji}\s]+$/u.test(texto)
}

// ==================== ROASTS Y CONSEJOS ====================
const ROASTS = [
  "eres el tipo de persona que ChatGPT reporta como abuso del sistema.",
  "tu historial de búsqueda asustaría hasta a la IA de Meta.",
  "si tu vida fuera un NFT, ya valdría 0 y nadie la reclamaría.",
  "tienes la misma energía que un criptobro después de un rug pull: en negación.",
  "eres la prueba de que el algoritmo de Tinder también comete errores graves.",
  "tienes cara de que te ghostearon hasta los bots de atención al cliente.",
  "eres como la IA generativa en 2026: promete mucho, alucina más y nadie confía en ti.",
  "tu autoestima depende de likes que ni tú te crees.",
  "tienes la misma vibra que un chatbot que dice 'entiendo tu frustración' y no resuelve nada.",
  "tu vida es como la inflación de 2026: sube el costo, baja el valor y nadie la entiende.",
  "tienes la estabilidad emocional de un mercado cripto a las 4 AM.",
  "eres el recordatorio de que la evolución también tiene bugs."
]
const FIRMAS_ROAST = [
  "no es bullying, es feedback del algoritmo.",
  "con cariño de alguien que no te quiere.",
  "no lo tomes personal, tómalo como reporte de errores.",
  "factura del psicólogo 2026: pendiente, con inflación incluida."
]
const CONSEJOS = [
  "no te preocupes por el futuro, la IA probablemente te reemplace antes de que puedas arruinarlo.",
  "la vida es como un modelo de lenguaje: inventa cosas con seguridad y espera que nadie revise.",
  "no guardes rencor, guarda capturas. Por si acaso.",
  "el dinero no da la felicidad, pero en 2026 ni el dinero alcanza, así que da igual.",
  "no confíes en nadie, ni en tu asistente de IA: te va a vender tus datos.",
  "si la vida te da limones, probablemente sea porque el cambio climático arruinó la cosecha."
]
const FIRMAS_CONSEJO = [
  "de nada, disfruta la distopía.",
  "esto no reemplaza terapia, obvio. En 2026 nada lo hace.",
  "firmado: alguien que te entiende más que tu propio feed."
]

const REACCIONES_RANDOM = [
  "JAJAJA qué", "???", "no entendí ni mergas", "y eso?", "ta bien",
  "me importa un carajo pero sigue", "no", "sí", "x2", ". _ .",
  "me vale", "👀", "💀", "🗿", "ya cállate", "no estés chingando"
]

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

// ==================== LLAMADA A LA API ====================
async function responderComoPersona(texto) {
  try {
    const prompt = `${PROMPT_PERSONALIDAD}\n\nUsuario: "${texto}"\nResponde en español con humor negro:`
    const url = `${API_URL}?text=${encodeURIComponent(prompt)}&key=${API_KEY}`
    
    const res = await fetch(url).then((r) => r.json())
    
    if (res?.status && res?.result) {
      let respuesta = res.result.trim()
      
      // Filtro anti-inglés de emergencia
      const palabrasIngles = ["hey", "what", "here", "talk", "sorry", "did you mean", "i'm", "you want", "are you"]
      const esIngles = palabrasIngles.some(p => respuesta.toLowerCase().includes(p))
      
      if (esIngles) {
         return "No te entendí ni mergas, háblame en español.";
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
      if (update.type !== "notify") return

      const m = update.messages?.[0]
      if (!m?.message || m.key.fromMe) return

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

      // 🛑 ANTI-SPAM CHECK (Ahora incluye repetidos, flood y cooldown)
      if (esSpam(jid, m.key.id, texto)) {
        return // Silencioso: ignora el spam sin responder nada
      }

      // 🛑 ANTI-INGLÉS/EMOJI: Si es solo un emoji, respuesta random corta
      if (esSoloEmoji(texto)) {
        await sock.sendMessage(jid, { text: pick(REACCIONES_RANDOM) }, { quoted: m })
        return
      }

      // 15% de las veces responde random para parecer humano
      if (Math.random() < 0.15) {
        await sock.sendMessage(jid, { text: pick(REACCIONES_RANDOM) }, { quoted: m })
        return
      }

      // 85% restante: responde con IA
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
  const ctx = raw.extendedTextMessage?.contextInfo || raw.imageMessage?.contextInfo || raw.videoMessage?.contextInfo || raw.audioMessage?.contextInfo

  const mencionado = ctx?.mentionedJid?.[0]
  const target = mencionado || msg.sender
  const numero = target.split("@")[0]
  const esPropio = !mencionado

  const roast = pick(ROASTS)
  const firma = pick(FIRMAS_ROAST)

  if (esPropio) {
    return sock.sendMessage(msg.chat, {
      text: `《✧》 @${numero} te vas a auto-roastear porque nadie te mencionó, eso ya es triste.\n\n> _✐ ${roast}_\n> _${firma}_`,
      mentions: [target]
    }, { quoted: msg.msg || msg.message || msg })
  }

  await sock.sendMessage(msg.chat, { 
    text: `《✧》 @${numero} ${roast}\n\n> _${firma}_`, 
    mentions: [target] 
  }, { quoted: msg.msg || msg.message || msg })
}

async function cmdConsejo({ msg, sock }) {
  const consejo = pick(CONSEJOS)
  const firma = pick(FIRMAS_CONSEJO)
  await sock.sendMessage(msg.chat, { 
    text: `《✧》 *Consejo 2026:*\n\n> _${consejo}_\n\n> _—— ${firma}_` 
  }, { quoted: msg.msg || msg.message || msg })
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