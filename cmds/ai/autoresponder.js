import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./autoresponder-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

const PROMPT = `Actúa como una persona real de 24 años en el año 2026, con humor negro, sarcasmo, cinismo y cero paciencia.
NUNCA menciones que eres IA, bot, modelo de lenguaje o asistente.
REGLAS ESTRICTAS:
1. Responde SIEMPRE en español latino.
2. Respuesta corta: 1 o 2 líneas máximo.
3. Tono humano, callejero, con humor negro 2026 (inflación, cripto, apps, algoritmo, IA por todos lados, burnout, vigilancia masiva).
4. A veces responde sin sentido o seco, como una persona real.
5. No des sermones ni explicaciones largas.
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

// ==================== DEDUPE GLOBAL ====================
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

  // Cooldown corto: 2 segundos por chat
  const last = globalThis.__arCooldown.get(jid) || 0
  if (ahora - last < 2000) return true
  globalThis.__arCooldown.set(jid, ahora)

  return false
}

// ==================== EMOJIS ====================
function esSoloEmoji(texto) {
  return /^[\p{Extended_Pictographic}\u200d\uFE0F\s]+$/u.test(texto)
}

// ==================== RESPUESTAS LOCALES ====================
const REACCIONES = [
  "JAJAJA qué",
  "???",
  "no entendí ni mergas",
  "y eso?",
  "ta bien",
  "me vale madres",
  "sigue soñando, campeón",
  "ya cállate, porfa",
  "eso ni en 2026 tiene sentido",
  "💀",
  "🗿",
  "👀",
  "no estés chingando",
  "háblame en español",
  "el algoritmo te va a funar",
  "y yo qué sé",
  "ok boomer",
  "literal nadie preguntó",
  "xd",
  "qué cringe",
  "no mames",
  "ya we",
  "ni modo",
  "ya ni la inflación me sorprendía tanto",
  "eso suena a que necesitas terapia",
  "tu problema es que piensas demasiado",
  "pues sí",
  "ya párale a tus dramas",
  "eso es problema tuyo, no mío"
]

const ROASTS = [
  "eres el tipo de persona que ChatGPT reporta como abuso del sistema.",
  "tu historial de búsqueda asustaría hasta a la IA de Meta.",
  "si tu vida fuera un NFT, ya valdría 0 y nadie la reclamaría.",
  "tienes la misma energía que un criptobro después de un rug pull: en negación total.",
  "eres la prueba de que el algoritmo de Tinder también comete errores graves.",
  "tienes cara de que te ghostearon hasta los bots de atención al cliente.",
  "eres como la IA generativa en 2026: promete mucho, alucina más y nadie confía en ti.",
  "tu vida amorosa está en modo avión desde 2023 y ni te enteraste.",
  "eres el equivalente humano de un correo de phishing: obvio, molesto y nadie cae.",
  "tienes la estabilidad emocional de un mercado cripto a las 4 AM.",
  "eres el recordatorio de que la evolución también tiene bugs.",
  "tu vida sexual es como tu señal de WhatsApp: aparece 'escribiendo' y nunca llega.",
  "eres tan relevante como un meme de 2020: nadie se acuerda de ti.",
  "tienes la misma presencia que un anuncio que todos saltamos.",
  "eres la persona que las apps de delivery marcan como 'cliente difícil'.",
  "tu personalidad es tan genérica que hasta la IA te confunde con otro usuario.",
  "eres el tipo de persona que se emociona con ofertas de Black Friday... en marzo.",
  "tienes más deudas que seguidores en Instagram.",
  "eres la razón por la que los algoritmos de recomendación están perdiendo fe en la humanidad.",
  "tu cuenta bancaria está más vacía que las promesas de los políticos en 2026.",
  "eres como el WiFi público: lento, inseguro y nadie confía en ti.",
  "tienes la misma utilidad que un tutorial de YouTube que nadie ve.",
  "eres el humano equivalente de una notificación que desactivas.",
  "tu carisma es tan bajo que hasta los bots de spam te ignoran."
]

const FIRMAS_ROAST = [
  "no es bullying, es feedback del algoritmo.",
  "con cariño de alguien que no te quiere.",
  "no lo tomes personal, tómalo como reporte de errores.",
  "factura del psicólogo 2026: pendiente, con inflación incluida.",
  "esto duele más que ver tu saldo bancario.",
  "firmado: la realidad que no puedes bloquear.",
  "con amor de tu futuro yo que se arrepiente de todo.",
  "esto es solo el comienzo de tu crisis existencial.",
  "al menos te di atención, aunque sea negativa."
]

const CONSEJOS = [
  "no te preocupes por el futuro, la IA probablemente te reemplace antes de que puedas arruinarlo.",
  "la vida es como un modelo de lenguaje: inventa cosas con seguridad y espera que nadie revise.",
  "no guardes rencor, guarda capturas. Por si acaso.",
  "el dinero no da la felicidad, pero en 2026 ni el dinero alcanza, así que da igual.",
  "no confíes en nadie, ni en tu asistente de IA: te va a vender tus datos.",
  "si la vida te da limones, probablemente sea porque el cambio climático arruinó la cosecha.",
  "ahorra dinero: en 2026 hasta respirar aire limpio es un lujo.",
  "no te compares con otros en redes sociales: todos mienten, incluso sus algoritmos.",
  "si sientes que no encajas, probablemente sea porque el sistema no fue diseñado para humanos.",
  "tu trabajo soñado ya no existe, pero hay apps que te pagan 3 pesos por ver anuncios.",
  "invierte en terapia: en 2026 es más barato que comprar una casa.",
  "no busques el amor en apps: están diseñadas para mantenerte soltero y pagando premium.",
  "la meditación ayuda, pero no tanto como tener un trust fund.",
  "si todo te sale mal, recuerda: al menos no eres un NFT.",
  "aprende a codear: en 2026 hasta los perros tienen portafolios de GitHub."
]

const FIRMAS_CONSEJO = [
  "de nada, disfruta la distopía.",
  "esto no reemplaza terapia, obvio. En 2026 nada lo hace.",
  "firmado: alguien que te entiende más que tu propio feed.",
  "con cariño de tu conciencia digital.",
  "esto vale más que tu plan de pensiones.",
  "firmado: el sistema que te vigila.",
  "con amor de quien ya se rindió.",
  "esto es lo más cercano a sabiduría que vas a obtener hoy."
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

    // Limpiar prefijos tipo "Respuesta:"
    respuesta = respuesta.replace(/^(respuesta|yo|tú):\s*/i, "").trim()

    // Filtro anti-inglés / anti-IA
    const bloqueados = [
      "did you mean", "what happened", "i'm here", "you want to talk",
      "sorry", "no problem", "as an ai", "i am an ai", "language model",
      "hey...", "are you", "i'm an", "i'm just"
    ]
    const low = respuesta.toLowerCase()
    if (bloqueados.some((b) => low.includes(b))) {
      return pick(REACCIONES)
    }

    // Si la API devuelve vacío o demasiado largo, fallback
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
  try {
    if (!raw?.message || !raw?.key || raw.key.fromMe) return
    const jid = raw.key.remoteJid
    if (!jid) return

    // Ignorar estados / broadcasts
    if (jid === "status@broadcast") return

    // Solo si el modo está activo en ese chat
    if (!estaActiva(jid)) return

    const texto = (
      raw.message?.conversation ||
      raw.message?.extendedTextMessage?.text ||
      raw.message?.imageMessage?.caption ||
      raw.message?.videoMessage?.caption ||
      ""
    ).trim()

    if (!texto) return

    // No interceptar comandos con prefijo
    if (PREFIJOS.some((p) => texto.startsWith(p))) return

    // Anti-spam / dedupe
    if (esDuplicado(jid, raw.key.id)) return

    // Si es solo emoji -> respuesta local en español (no API)
    if (esSoloEmoji(texto)) {
      await sock.sendMessage(jid, { text: pick(REACCIONES) }, { quoted: raw })
      return
    }

    // 20% respuestas locales humanas / 80% API
    if (Math.random() < 0.20) {
      await sock.sendMessage(jid, { text: pick(REACCIONES) }, { quoted: raw })
      return
    }

    const respuesta = await responderHumano(texto)
    await sock.sendMessage(
      jid,
      { text: respuesta || pick(REACCIONES) },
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
      src.includes("[vida-listener]") ||
      src.includes("vida-listener") ||
      src.includes("vidaAttachedSocks") ||
      src.includes("vida_v2") ||
      src.includes("vidaProcessedMsgs") ||
      src.includes("global.vidaCooldowns") ||
      fn.__arListener === true // quitamos también nuestro listener anterior para dejar solo 1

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
  console.log("✅ [autoresponder] Listener único enganchado")
}

// ==================== HOOK BEFORE (si tu framework lo soporta) ====================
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
    return msg.reply("《✧》 *Autoresponder ACTIVADO*.\n> Escríbeme sin prefijo y te contesto como persona real con humor negro 😎")
  }

  if (accion === "off") {
    state[jid] = false
    saveState(state)
    return msg.reply("《✧》 *Autoresponder DESACTIVADO*.\n> Solo responderé a comandos con prefijo.")
  }

  const estado = state[jid] ? "ON" : "OFF"
  return msg.reply(`《✧》 Autoresponder: *${estado}*\n> Usa *#ar on* o *#ar off*`)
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
      text: `《✧》 @${numero} te vas a auto-roastear porque nadie te mencionó, eso ya es triste.\n\n> _${roast}_\n> _${firma}_`,
      mentions: [target]
    }, { quoted: msg.msg })
  }

  await sock.sendMessage(msg.chat, {
    text: `《✧》 @${numero} ${roast}\n\n> _${firma}_`,
    mentions: [target]
  }, { quoted: msg.msg })
}

async function cmdConsejo({ msg, sock }) {
  await sock.sendMessage(msg.chat, {
    text: `《✧》 *Consejo 2026:*\n\n> _${pick(CONSEJOS)}_\n\n> _— ${pick(FIRMAS_CONSEJO)}_`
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