import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./autoresponder-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

// Ajustes de frecuencia para que no conteste a cada rato
const COOLDOWN_MS = 12000 // 12 segundos entre respuestas en el mismo chat
const PROBABILIDAD_RESPONDER = 0.35 // 35% de probabilidad en mensajes normales

const PROMPT = `Actúa como una persona real de 24 años en el año 2026, con humor negro, sarcasmo, cinismo y poca paciencia.
NUNCA menciones que eres IA, bot, modelo de lenguaje o asistente.
REGLAS ESTRICTAS:
1. Responde SIEMPRE en español latino natural, sin caracteres raros ni símbolos rotos.
2. Respuesta corta: 1 línea (máximo 2 si hace falta).
3. Puedes usar formato de WhatsApp ocasionalmente (*negrita*, _cursiva_, ~tachada~ o \`monoespaciado\`) cuando dé énfasis o gracia, sin exagerar.
4. No repitas muletillas ni frases cliché en cada mensaje.
5. Si dicen algo absurdo o exagerado, puedes usar variaciones del meme "proyectarse" ("me proyecto", "te proyectaste feo", "proyectadas 3000"), pero NO en todos los mensajes.
6. Usa algún emoji ocasional si encaja con el tono, sin saturar.
7. No des sermones ni explicaciones largas.
Usuario dijo: "%TEXT%"
Tu respuesta (solo texto en español):`

// ==================== ESTADO ====================
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")) } catch { return {} }
}
function saveState(s) {
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)) } catch {}
}
function estaActiva(jid) { return loadState()[jid] === true }

// ==================== DEDUPE + COOLDOWN ====================
if (!globalThis.__arProcessed) globalThis.__arProcessed = new Set()
if (!globalThis.__arCooldown) globalThis.__arCooldown = new Map()
if (!globalThis.__arInFlight) globalThis.__arInFlight = new Set()

function puedeResponder(jid, msgId) {
  const ahora = Date.now()
  const key = `${jid}_${msgId}`

  if (globalThis.__arProcessed.has(key) || globalThis.__arInFlight.has(key)) {
    return false
  }

  const last = globalThis.__arCooldown.get(jid) || 0
  if (ahora - last < COOLDOWN_MS) {
    return false
  }

  globalThis.__arProcessed.add(key)
  globalThis.__arInFlight.add(key)
  globalThis.__arCooldown.set(jid, ahora)

  if (globalThis.__arProcessed.size > 500) {
    const first = globalThis.__arProcessed.values().next().value
    globalThis.__arProcessed.delete(first)
  }

  return true
}

function liberarInFlight(jid, msgId) {
  globalThis.__arInFlight.delete(`${jid}_${msgId}`)
}

// ==================== DETECTOR DE EMOJIS ====================
function esSoloEmoji(texto) {
  return /^[\p{Extended_Pictographic}\u200d\uFE0F\s]+$/u.test(texto)
}

// ==================== LIMPIEZA DE TEXTO ====================
function limpiarTexto(str) {
  if (!str || typeof str !== "string") return ""
  return str
    .replace(/\uFFFD+/g, "")
    .replace(/^(respuesta|yo|tú|bot|ia):\s*/i, "")
    .replace(/[ \t]+/g, " ")
    .trim()
}

// ==================== RESPUESTAS LOCALES ====================
const REACCIONES = [
  "aja, y luego? 🙄",
  "*ta bien*, campeón 👍",
  "_me da igual_ 🥱",
  "ya duérmete 😴",
  "qué onda contigo 💀",
  "no te entendí nada 🤡",
  "sigue en tu viaje 🚀",
  "_me proyecto_ 🫠",
  "*te proyectaste* bien feo 📉",
  "`proyectadas 3000` 🗿",
  "el WiFi del cerebro anda fallando 📶",
  "se cayó el servidor de tus ideas 💥",
  "~modo avión~ activado ✈️",
  "💀",
  "🗿",
  "🫠",
  "🤡"
]

const ROASTS = [
  "eres el tipo de persona que *ChatGPT* reporta como abuso del sistema 🤖📉.",
  "tu historial de búsqueda asustaría hasta a la _IA de Meta_ 👀💀.",
  "si tu vida fuera un `NFT`, ya valdría *0* y nadie la reclamaría 🪫🤡.",
  "tienes la misma energía que un criptobro después de un _rug pull_: en negación 📉🫠.",
  "eres la prueba de que el algoritmo de *Tinder* también comete errores graves 💔🗿.",
  "tienes cara de que te ghostearon hasta los bots de atención al cliente 👻🤖.",
  "eres como la IA generativa: promete mucho, ~alucina más~ y nadie confía en ti 🧠💥.",
  "tu vida amorosa está en `modo avión` desde hace rato y ni te enteraste ✈️💔.",
  "eres el equivalente humano de un correo de *phishing*: obvio, molesto y nadie cae 🎣🤡.",
  "tienes la estabilidad emocional de un mercado cripto a las *4 AM* ⏰📉.",
  "eres el recordatorio de que la evolución también tiene `bugs` 🐛💀.",
  "parece que viste un espejo y te asustaste de tu propia existencia 🪞🫠.",
  "tienes más *red flags* que un estadio de fútbol en final de copa 🚩🏟️.",
  "hasta tu sombra se toma descansos de aguantarte 🌑😮‍💨."
]

const FIRMAS_ROAST = [
  "_no es bullying, es feedback del algoritmo_ 📊.",
  "_con cariño de alguien que no te quiere_ 🖤.",
  "_no lo tomes personal, tómalo como reporte de errores_ 🛠️.",
  "_factura del psicólogo: pendiente, con recargo_ 🧾💸.",
  "_crédito social: -500 por existir_ 📉."
]

const CONSEJOS = [
  "no te preocupes por el futuro, la *IA* probablemente te reemplace antes de que puedas arruinarlo 🤖✨.",
  "la vida es como un modelo de lenguaje: inventa cosas con seguridad y espera que nadie revise 🧠🎲.",
  "no guardes rencor, *guarda capturas* 📸👀.",
  "el dinero no da la felicidad, pero ~tampoco ayuda a pagarla~ 💸🫠.",
  "no confíes en nadie, ni en tu propio `historial de navegador` 🕵️‍♂️💀.",
  "si la vida te da limones, asegúrate de que no vengan con factura de envío 🍋📦.",
  "si algo puede salir mal, probablemente ya esté en proceso de salir mal ⏳🔥.",
  "bájale dos rayitas al drama, que ni es novela de horario estelar 🎬🙄."
]

const FIRMAS_CONSEJO = [
  "_de nada, disfruta el caos_ 🍿.",
  "_esto no reemplaza terapia, obvio_ 🛋️.",
  "_firmado: alguien que ve tu feed peor que tú_ 📱💀."
]

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

// ==================== LLAMADA A LA API ====================
async function responderHumano(texto) {
  try {
    const prompt = PROMPT.replace("%TEXT%", texto.replace(/"/g, "'"))
    const url = `${API_URL}?text=${encodeURIComponent(prompt)}&key=${API_KEY}`
    const res = await fetch(url).then((r) => r.json())

    if (!res?.status || !res?.result) return null

    const respuesta = limpiarTexto(res.result)

    const bloqueados = [
      "did you mean", "what happened", "i'm here", "you want to talk",
      "sorry", "no problem", "as an ai", "i am an ai", "language model",
      "hey...", "are you", "i'm an", "i'm just", "hello, i'm"
    ]
    const low = respuesta.toLowerCase()
    if (bloqueados.some((b) => low.includes(b))) {
      return pick(REACCIONES)
    }

    if (!respuesta || respuesta.length > 220) {
      return pick(REACCIONES)
    }

    return respuesta
  } catch (e) {
    console.error("[autoresponder-api]", e)
    return null
  }
}

// ==================== PROCESAR MENSAJE ====================
async function procesarMensaje(raw, sock) {
  const jid = raw?.key?.remoteJid
  const msgId = raw?.key?.id

  try {
    if (!raw?.message || !raw?.key || raw.key.fromMe) return
    if (!jid || jid === "status@broadcast") return
    if (!estaActiva(jid)) return

    const texto = limpiarTexto(
      raw.message?.conversation ||
      raw.message?.extendedTextMessage?.text ||
      raw.message?.imageMessage?.caption ||
      raw.message?.videoMessage?.caption ||
      ""
    )

    if (!texto) return
    if (PREFIJOS.some((p) => texto.startsWith(p))) return

    // Filtro de probabilidad para no responder a todo
    if (!esSoloEmoji(texto) && Math.random() > PROBABILIDAD_RESPONDER) {
      return
    }

    // Anti-spam (ID + en curso + cooldown por chat)
    if (!puedeResponder(jid, msgId)) return

    if (esSoloEmoji(texto)) {
      await sock.sendMessage(jid, { text: pick(REACCIONES) }, { quoted: raw })
      return
    }

    // 25% reacción corta local / 75% API
    if (Math.random() < 0.25) {
      await sock.sendMessage(jid, { text: pick(REACCIONES) }, { quoted: raw })
      return
    }

    const respuesta = await responderHumano(texto)
    if (!respuesta) return

    await sock.sendMessage(jid, { text: respuesta }, { quoted: raw })
  } catch (e) {
    console.error("[autoresponder-procesar]", e)
  } finally {
    if (jid && msgId) liberarInFlight(jid, msgId)
  }
}

// ==================== LIMPIAR LISTENERS VIEJOS ====================
function limpiarListenersViejos(sock) {
  if (!sock?.ev || typeof sock.ev.listeners !== "function") return
  const evento = "messages.upsert"
  const listeners = sock.ev.listeners(evento)

  for (const fn of listeners) {
    const src = typeof fn === "function" ? fn.toString() : ""
    const esViejo =
      src.includes("vida-listener") ||
      src.includes("vida_v2") ||
      src.includes("vidaProcessedMsgs") ||
      src.includes("global.vidaCooldowns") ||
      fn.__arListener === true

    if (esViejo) {
      try {
        if (typeof sock.ev.off === "function") sock.ev.off(evento, fn)
        else if (typeof sock.ev.removeListener === "function") sock.ev.removeListener(evento, fn)
      } catch {}
    }
  }
}

// ==================== LISTENER ÚNICO ====================
async function arListener(update) {
  try {
    if (update.type !== "notify") return
    const mensajes = update.messages || []
    for (const m of mensajes) {
      if (m?.message && !m.key.fromMe) {
        await procesarMensaje(m, arListener.__sock)
      }
    }
  } catch (e) {
    console.error("[autoresponder-listener]", e)
  }
}
arListener.__arListener = true

function attachListener(sock) {
  if (!sock?.ev) return
  limpiarListenersViejos(sock)
  arListener.__sock = sock
  sock.ev.on("messages.upsert", arListener)
}

// ==================== HOOK BEFORE ====================
export async function before(a, b) {
  try {
    const raw =
      a?.msg?.key ? a.msg :
      a?.key ? a :
      a?.msg?.msg?.key ? a.msg.msg : null

    const sock = a?.sock || b?.sock || b
    if (!raw || !sock) return
    await procesarMensaje(raw, sock)
  } catch (e) {
    console.error("[autoresponder-before]", e)
  }
}

// ==================== COMANDOS ====================
async function cmdAutoResponder({ msg, sock, args }) {
  attachListener(sock)

  const jid = msg.chat
  const accion = (args[0] || "").toLowerCase()
  const state = loadState()

  if (accion === "on") {
    state[jid] = true
    saveState(state)
    return msg.reply("《✧》 *Autoresponder ACTIVADO* 🔥\n> _Responderé de vez en cuando sin prefijo_ 😏")
  }

  if (accion === "off") {
    state[jid] = false
    saveState(state)
    return msg.reply("《✧》 *Autoresponder DESACTIVADO* 💤\n> _Solo responderé a comandos con prefijo_")
  }

  const estado = state[jid] ? "*ON*" : "*OFF*"
  return msg.reply(`《✧》 Autoresponder: ${estado} ⚙️\n> Usa *#ar on* o *#ar off*`)
}

async function cmdRoast({ msg, sock }) {
  const raw = msg.msg?.message || {}
  const ctx = raw.extendedTextMessage?.contextInfo || raw.imageMessage?.contextInfo || raw.videoMessage?.contextInfo || raw.audioMessage?.contextInfo
  const mencionado = ctx?.mentionedJid?.[0]
  const target = mencionado || msg.sender
  const numero = target.split("@")[0]
  const roast = pick(ROASTS)
  const firma = pick(FIRMAS_ROAST)

  if (!mencionado) {
    return sock.sendMessage(msg.chat, {
      text: `《✧》 @${numero} *te vas a auto-roastear* porque nadie te mencionó, ~eso ya es triste~ 😭🤡\n\n> ${roast}\n> ${firma}`,
      mentions: [target]
    }, { quoted: msg.msg })
  }

  await sock.sendMessage(msg.chat, {
    text: `《✧》 @${numero} ${roast}\n\n> ${firma}`,
    mentions: [target]
  }, { quoted: msg.msg })
}

async function cmdConsejo({ msg, sock }) {
  await sock.sendMessage(msg.chat, {
    text: `《✧》 *Consejo* 💡\n\n> ${pick(CONSEJOS)}\n\n> — ${pick(FIRMAS_CONSEJO)}`
  }, { quoted: msg.msg })
}

// ==================== PLUGIN ====================
export default {
  command: ["autoresponder", "ar", "vida", "ia", "ai", "roast", "bardo", "insulto", "consejo", "sabiduria"],
  category: "fun",
  run: async ({ msg, sock, args }) => {
    attachListener(sock)

    const texto = msg.text || ""
    const sinPrefijo = texto.replace(/^[#\/\.!]+/, "").trim()
    const cmd = (sinPrefijo.split(/\s+/)[0] || "").toLowerCase()

    if (["autoresponder", "ar", "vida", "ia", "ai"].includes(cmd)) {
      return cmdAutoResponder({ msg, sock, args })
    }
    if (["roast", "bardo", "insulto"].includes(cmd)) {
      return cmdRoast({ msg, sock })
    }
    if (["consejo", "sabiduria"].includes(cmd)) {
      return cmdConsejo({ msg, sock })
    }
  }
}
