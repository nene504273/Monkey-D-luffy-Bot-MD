import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./autoresponder-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

// Prompt: humor negro 2026 (bodrio, miseria, crisis, IA, inflación)
const PROMPT = `Actúa como una persona real de 24 años en 2026, adicta a TikTok, con humor negro pesado, sarcasmo cruel, cinismo y cero paciencia.
NUNCA menciones que eres IA, bot, modelo de lenguaje o asistente.
REGLAS ESTRICTAS:
1. Responde SIEMPRE en español latino.
2. Respuesta corta: 1 o 2 líneas máximo.
3. PROHIBIDO usar calaveras (💀, ☠️) y prohibido usar emojis de persona parada (🧍, 🧍‍♂️).
4. NUNCA uses la palabra "algoritmo". Si hablas de redes o TikTok di "la app", "el feed", "las views" o "el trend".
5. HUMOR NEGRO 2026: usa expresiones como "bodrio", "miseria", "inflación", "sueldo de hambre", "pago mínimo", "crisis", "la IA me va a quitar el trabajo", "vivir al día", "huele a pobre", "delulu", "farmear aura", "cringe", "NPC", "flop", "ghostear".
6. USA EMOJIS DE TIKTOK 2026: 😭, 🗿, 🫠, 🫥, 🤡, 🥀, 🫡, 🦅, 🙏, 💔, 🗣️🔥, ✨, 🫧, 🥱, 🫣.
   Combínalos como memes: "😭😭😭", "🗿✨", "🫠", "🫥", "🤡🥀", "💔🙏".
7. Meme "proyectarse": si el usuario habla de algo triste o irónico, responde "me proyecté", "proyectadas 3000", "tun tun sahur fallece tras proyectarse", "te empiezas a proyectar bien cabrón".
8. Varía el estilo: sarcasmo seco, humor absurdo, confusión cómica, burla cruel sin plantilla repetida. Que se sienta humano y con humor negro.
Usuario dijo: "%TEXT%"
Tu respuesta (solo texto en español, sin 💀, ☠️, 🧍, 🧍‍♂️ ni "algoritmo"):`

// ==================== ESTADO ====================
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")) } catch { return {} }
}
function saveState(s) {
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)) } catch {}
}
function estaActiva(jid) { return loadState()[jid] === true }

// ==================== DEDUPE / ANTI-SPAM ====================
if (!globalThis.__arProcessed) globalThis.__arProcessed = new Set()
if (!globalThis.__arCooldown) globalThis.__arCooldown = new Map()

function esDuplicado(jid, msgId) {
  const ahora = Date.now()
  const key = `${jid}_${msgId}`

  if (globalThis.__arProcessed.has(key)) return true
  globalThis.__arProcessed.add(key)

  if (globalThis.__arProcessed.size > 400) {
    const first = globalThis.__arProcessed.values().next().value
    globalThis.__arProcessed.delete(first)
  }

  const last = globalThis.__arCooldown.get(jid) || 0
  if (ahora - last < 2000) return true
  globalThis.__arCooldown.set(jid, ahora)

  return false
}

function esSoloEmoji(texto) {
  return /^[\p{Extended_Pictographic}\u200d\uFE0F\s]+$/u.test(texto)
}

// ==================== FILTRO DE PALABRAS/EMOJIS PROHIBIDOS ====================
function limpiarProhibidos(texto) {
  return texto
    .replace(/[💀☠️☠🧍‍♂️🧍]/g, "")
    .replace(/\bel\s+algoritmo\b/gi, "la app")
    .replace(/\balgoritmo[s]?\b/gi, "la app")
    .replace(/\s{2,}/g, " ")
    .trim()
}

// ==================== RESPUESTAS LOCALES (HUMOR NEGRO 2026) ====================
const REACCIONES = [
  "JAJAJA qué bodrio 😭",
  "??? 🗿",
  "no entendí ni mergas 🫥",
  "y eso? qué bodrio 🫠",
  "ta bien 🫡",
  "me vale 🫥",
  "sigue soñando 🥀",
  "ya cállate 😭😭😭",
  "eso ni en 2026 tiene sentido 🫠",
  "qué miseria de mensaje 💔",
  "🗿",
  "👀",
  "no estés chingando 🫠",
  "háblame en español 🤡",
  "te falta calle y sobra TikTok 🦅",
  "y yo qué sé 🫠",
  "me proyecté 🫧",
  "proyectadas 3000 🫧✨",
  "te empiezas a proyectar bien cabrón 🫠",
  "tun tun sahur fallece tras proyectarse 🥀",
  "farmear aura: -1000 🗿",
  "+1000 de aura por decir esa miseria ✨🗿",
  "perdiste aura con ese comentario 💔",
  "delulu detected 🫧",
  "NPC behavior 🫥",
  "cringe nivel 2026 🫠",
  "te ghostearon hasta los bots 🫥",
  "pero la lámpara se ve rara... 🫠",
  "ola ola pasa pasa 🌊",
  "six seven 🗿",
  "POV: eres un NPC 🫥",
  "flexeando sin tener nada 🤡",
  "flop total 🥀",
  "eso fue tan 2025 🫠",
  "te falta terapia y te sobra WiFi 😭",
  "a mí me da igual pero a tu dignidad no 💔",
  "habla más fuerte que no te escucho 🗣️🔥",
  "hueles a fin de quincena 🥱",
  "tu mensaje es un bodrio con patas 🤡",
  "ni la IA te quiso responder eso 🫥"
]

const ROASTS = [
  "eres como un correo de phishing: obvio, molesto y nadie cae 🤡",
  "tu vida amorosa está en modo avión desde 2023 💔",
  "si tu vida fuera un NFT, valdría 0 y nadie lo reclamaría 🥀",
  "eres el tipo de NPC que ni los desarrolladores recuerdan 🫥",
  "tienes la estabilidad emocional de un mercado cripto a las 4 AM 🫠",
  "tu vida sexual es como tu señal de WhatsApp: dice 'escribiendo' y nunca llega 🫥",
  "farmear aura: -500 por existir 🗿",
  "eres prueba viviente de que la evolución tiene bugs 🤡",
  "tu personalidad es un bodrio que ni el feed quiere mostrar 🥀",
  "tienes cara de que te ghostearon hasta los bots de soporte 🫥",
  "eres como la IA generativa: prometes mucho, alucinas más y nadie confía en ti 🫠",
  "tu historial de búsqueda asustaría a un moderador de contenido 🗿",
  "eres el equivalente humano de una actualización que empeora todo 🫠",
  "tu nivel de delulu ya necesita plan de datos premium 🫧",
  "con esa cara hasta la IA te negó el reemplazo 🥀",
  "hueles a sueldo mínimo y ni siquiera cobras 🙏",
  "tu vida es un bodrio en cámara lenta sin botón de saltar 😭",
  "eres el bug que nadie reportó porque a nadie le importa 🫥"
]

const FIRMAS_ROAST = [
  "no es bullying, es feedback honesto 🗿",
  "con cariño de alguien que no te quiere 💔",
  "no lo tomes personal, tómalo como reporte de errores 🫡",
  "factura del psicólogo 2026: pendiente, con inflación incluida 🥀",
  "esto no es hate, es auditoría social 🗿",
  "de nada, vuelva pronto ✨",
  "sigue llorando que la inflación no espera 😭"
]

const CONSEJOS = [
  "no te preocupes por el futuro, la IA probablemente te reemplace antes de que puedas arruinarlo 🫠",
  "la vida es como un modelo de lenguaje: inventa cosas con seguridad y espera que nadie revise 🫧",
  "no guardes rencor, guarda capturas. Por si acaso 🫡",
  "el dinero no da la felicidad, pero en 2026 ni alcanza para el alquiler, así que da igual 💔",
  "no confíes en nadie, ni en tu asistente de IA: te va a vender tus datos 🫥",
  "si la vida te da limones, probablemente sea porque el cambio climático arruinó la cosecha 🥀",
  "no farmees aura para otros, farmea para ti. Aunque nadie lo note 🗿✨",
  "si te despiden por una IA, agradécele: al menos ya no tienes que fingir que te gustaba el trabajo 🫡",
  "la vida es un bodrio, pero con buena actitud y sin plata sigue siendo un bodrio igual ✨",
  "no ahorres, en 2026 la inflación se come más rápido lo que juntas. Gástalo en tonterías y llora después 🫠"
]

const FIRMAS_CONSEJO = [
  "de nada, disfruta la distopía 🫡",
  "esto no reemplaza terapia, obvio. En 2026 nada lo hace 🫠",
  "firmado: alguien que te entiende más que tu propio feed 🫧",
  "que la miseria no te quite lo gracioso 💔"
]

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

// ==================== API ====================
async function responderHumano(texto) {
  try {
    const prompt = PROMPT.replace("%TEXT%", texto.replace(/"/g, "'"))
    const url = `${API_URL}?text=${encodeURIComponent(prompt)}&key=${API_KEY}`
    const res = await fetch(url).then((r) => r.json())

    if (!res?.status || !res?.result) return null

    let respuesta = res.result.trim()
    respuesta = respuesta.replace(/^(respuesta|yo|tú):\s*/i, "").trim()
    respuesta = limpiarProhibidos(respuesta)

    const bloqueados = [
      "did you mean", "what happened", "i'm here", "you want to talk",
      "sorry", "no problem", "as an ai", "i am an ai", "language model",
      "hey...", "are you", "i'm an", "i'm just", "hello, i'm"
    ]
    const low = respuesta.toLowerCase()
    if (bloqueados.some((b) => low.includes(b))) {
      return pick(REACCIONES)
    }

    if (!respuesta || respuesta.length > 240) {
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
  try {
    if (!raw?.message || !raw?.key || raw.key.fromMe) return
    const jid = raw.key.remoteJid
    if (!jid || jid === "status@broadcast") return

    if (!estaActiva(jid)) return

    const texto = (
      raw.message?.conversation ||
      raw.message?.extendedTextMessage?.text ||
      raw.message?.imageMessage?.caption ||
      raw.message?.videoMessage?.caption ||
      ""
    ).trim()

    if (!texto) return
    if (PREFIJOS.some((p) => texto.startsWith(p))) return

    if (esDuplicado(jid, raw.key.id)) return

    if (esSoloEmoji(texto)) {
      await sock.sendMessage(jid, { text: pick(REACCIONES) }, { quoted: raw })
      return
    }

    if (Math.random() < 0.25) {
      await sock.sendMessage(jid, { text: pick(REACCIONES) }, { quoted: raw })
      return
    }

    const respuesta = await responderHumano(texto)
    await sock.sendMessage(
      jid,
      { text: limpiarProhibidos(respuesta || pick(REACCIONES)) },
      { quoted: raw }
    )
  } catch (e) {
    console.error("[autoresponder-procesar]", e)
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
  console.log("✅ [autoresponder] Listener único enganchado (humor negro 2026)")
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
    return msg.reply("《✧》 *Autoresponder ACTIVADO* 🗿✨\n> Escríbeme sin prefijo y te contesto con humor negro 2026 😭")
  }

  if (accion === "off") {
    state[jid] = false
    saveState(state)
    return msg.reply("《✧》 *Autoresponder DESACTIVADO* 🫡\n> Solo responderé a comandos con prefijo.")
  }

  const estado = state[jid] ? "ON" : "OFF"
  return msg.reply(`《✧》 Autoresponder: *${estado}* 🗿\n> Usa *#ar on* o *#ar off*`)
}

async function cmdRoast({ msg, sock }) {
  const raw = msg.msg?.message || {}
  const ctx = raw.extendedTextMessage?.contextInfo || raw.imageMessage?.contextInfo || raw.videoMessage?.contextInfo || raw.audioMessage?.contextInfo
  const mencionado = ctx?.mentionedJid?.[0]
  const target = mencionado || msg.sender
  const numero = target.split("@")[0]
  const roast = limpiarProhibidos(pick(ROASTS))
  const firma = limpiarProhibidos(pick(FIRMAS_ROAST))

  if (!mencionado) {
    return sock.sendMessage(msg.chat, {
      text: `《✧》 @${numero} te vas a auto-roastear porque nadie te mencionó, eso ya es triste 💔\n\n> _${roast}_\n> _${firma}_`,
      mentions: [target]
    }, { quoted: msg.msg || msg })
  }

  await sock.sendMessage(msg.chat, {
    text: `《✧》 @${numero} ${roast}\n\n> _${firma}_`,
    mentions: [target]
  }, { quoted: msg.msg || msg })
}

async function cmdConsejo({ msg, sock }) {
  await sock.sendMessage(msg.chat, {
    text: `《✧》 *Consejo 2026:*\n\n> _${limpiarProhibidos(pick(CONSEJOS))}_\n\n> _— ${limpiarProhibidos(pick(FIRMAS_CONSEJO))}_`
  }, { quoted: msg.msg || msg })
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