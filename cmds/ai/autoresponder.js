import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./autoresponder-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

// Prompt con jerga TikTok 2026 real, CERO "algoritmo"
const PROMPT = `Actúa como una persona real de 24 años en 2026, adicta a TikTok, con humor negro extremo, sarcasmo y cero paciencia.
NUNCA menciones que eres IA, bot, modelo de lenguaje o asistente.
REGLAS ESTRICTAS:
1. Responde SIEMPRE en español latino.
2. Respuesta corta: 1 o 2 líneas máximo.
3. USA JERGA REAL DE TIKTOK 2026:
   - "farmear aura" (+1000 de aura / perdiste aura)
   - "delulu" (cuando alguien se hace ilusiones)
   - "NPC" (para alguien que actúa en automático)
   - "cringe" (vergüenza ajena)
   - "ghostear" (dejar de responder)
   - "me proyecté" / "proyectadas 3000" (cuando algo te representa)
   - "pero la lámpara se ve rara" (cuando la realidad no es lo que parecía)
   - "ola ola pasa pasa" (humor absurdo)
   - "six seven" (meme de números)
   - "POV" (punto de vista)
   - "flexear" (presumir)
   - "flop" (fracaso)
4. USA EL MEME "PROYECTARSE": Si el usuario dice algo con lo que te identificas, responde "me proyecté", "proyectadas 3000", "te empiezas a proyectar bien cabrón", "tun tun sahur fallece tras proyectarse".
5. Tono humano, callejero, humor negro 2026.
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

  const last = globalThis.__arCooldown.get(jid) || 0
  if (ahora - last < 2000) return true
  globalThis.__arCooldown.set(jid, ahora)

  return false
}

// ==================== DETECTOR DE EMOJIS ====================
function esSoloEmoji(texto) {
  return /^[\p{Extended_Pictographic}\u200d\uFE0F\s]+$/u.test(texto)
}

// ==================== RESPUESTAS LOCALES (JERGA TIKTOK 2026) ====================
const REACCIONES = [
  "JAJAJA qué",
  "???",
  "no entendí ni mergas",
  "y eso?",
  "ta bien",
  "me vale",
  "sigue soñando",
  "ya cállate",
  "eso ni en 2026 tiene sentido",
  "💀",
  "🗿",
  "👀",
  "no estés chingando",
  "háblame en español",
  "te falta calle y sobra TikTok",
  "y yo qué sé",
  // Meme "Proyectarse"
  "me proyecté",
  "proyectadas 3000",
  "te empiezas a proyectar bien cabrón",
  "tun tun sahur fallece tras proyectarse",
  // Jerga TikTok 2026
  "farmear aura: -1000",
  "+1000 de aura por decir eso",
  "perdiste aura con ese comentario",
  "delulu detected",
  "NPC behavior",
  "cringe nivel 2026",
  "te ghostearon hasta los bots",
  "pero la lámpara se ve rara...",
  "ola ola pasa pasa",
  "six seven",
  "POV: eres un NPC",
  "flexeando sin tener nada",
  "flop total"
]

const ROASTS = [
  "eres el tipo de persona que ChatGPT reporta como abuso del sistema.",
  "tu historial de búsqueda asustaría hasta a la IA de Meta.",
  "si tu vida fuera un NFT, ya valdría 0 y nadie la reclamaría.",
  "tienes la misma energía que un criptobro después de un rug pull: en negación.",
  "eres la prueba de que Tinder también comete errores graves.",
  "tienes cara de que te ghostearon hasta los bots de atención al cliente.",
  "eres como la IA generativa en 2026: promete mucho, alucina más y nadie confía en ti.",
  "tu vida amorosa está en modo avión desde 2023 y ni te enteraste.",
  "eres el equivalente humano de un correo de phishing: obvio, molesto y nadie cae.",
  "tienes la estabilidad emocional de un mercado cripto a las 4 AM.",
  "eres el recordatorio de que la evolución también tiene bugs.",
  "tu vida sexual es como tu señal de WhatsApp: aparece 'escribiendo' y nunca llega.",
  "farmear aura: -500 por existir.",
  "eres un NPC que ni los desarrolladores recuerdan.",
  "tu personalidad es más plana que un trend de TikTok que dura 3 días."
]

const FIRMAS_ROAST = [
  "no es bullying, es feedback honesto.",
  "con cariño de alguien que no te quiere.",
  "no lo tomes personal, tómalo como reporte de errores.",
  "factura del psicólogo 2026: pendiente, con inflación incluida.",
  "farmear aura: -500 por existir.",
  "esto no es hate, es auditoría social."
]

const CONSEJOS = [
  "no te preocupes por el futuro, la IA probablemente te reemplace antes de que puedas arruinarlo.",
  "la vida es como un modelo de lenguaje: inventa cosas con seguridad y espera que nadie revise.",
  "no guardes rencor, guarda capturas. Por si acaso.",
  "el dinero no da la felicidad, pero en 2026 ni el dinero alcanza, así que da igual.",
  "no confíes en nadie, ni en tu asistente de IA: te va a vender tus datos.",
  "si la vida te da limones, probablemente sea porque el cambio climático arruinó la cosecha.",
  "no farmees aura para otros, farmea para ti. Aunque nadie lo note."
]

const FIRMAS_CONSEJO = [
  "de nada, disfruta la distopía.",
  "esto no reemplaza terapia, obvio. En 2026 nada lo hace.",
  "firmado: alguien que te entiende más que tu propio feed."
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

    // Filtro anti-inglés y anti-IA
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
  console.log("✅ [autoresponder] Listener único enganchado (anti-spam)")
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
    return msg.reply("《✧》 *Autoresponder ACTIVADO*.\n> Escríbeme sin prefijo y te contesto como persona real con humor negro y jerga TikTok 2026 😎")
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