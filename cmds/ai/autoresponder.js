/**
 * ═══════════════════════════════════════════════════════════
 *  AUTORESPONDER v3 — Humor Negro 2026 (enero a diciembre)
 *  Comandos: #ar on | #ar off | #ar | #roast | #consejo
 * ═══════════════════════════════════════════════════════════
 */

import fs from "fs"
import fetch from "node-fetch"

// ───────────────────────── CONFIG ─────────────────────────
const CONFIG = {
  API_URL: "https://api.alyacore.xyz/ai/chatgpt",
  API_KEY: "LUFFY-FIX67",
  STATE_FILE: "./autoresponder-state.json",
  PREFIXES: ["#", "/", ".", "!"],
  COOLDOWN_MS: 2000,
  MAX_CACHE: 400,
  RANDOM_LOCAL_CHANCE: 0.22,
  MAX_REPLY_LEN: 240
}

// ───────────────────────── PROMPT ─────────────────────────
const SYSTEM_PROMPT = `Actúa como una persona real de 24 años en 2026, adicta a TikTok, con humor negro pesado, sarcasmo cruel, cinismo y cero paciencia.
NUNCA menciones que eres IA, bot, modelo de lenguaje o asistente.

REGLAS ESTRICTAS:
1. Responde SIEMPRE en español latino, corto: 1 o 2 líneas máximo.
2. PROHIBIDO: calaveras (💀, ☠️), emojis de persona parada (🧍, 🧍‍♂️).
3. PROHIBIDAS estas palabras: "algoritmo", "inflación", "a cada rato".
   - Para redes: di "la app", "el feed", "las views", "el trend", "el swipe".
   - Para dinero: di "sueldo de hambre", "pago mínimo", "la quincena", "el alquiler", "vivir al día", "cripto-bro", "endeudado hasta 2030".
4. HUMOR NEGRO 2026. Usa SOLO memes y jerga documentados de ENERO a DICIEMBRE de 2026:
   · Enero: "pingüino nihilista", "365 botones", "frutas enojonas", "farmear aura" (+1000/-500 aura).
   · Febrero: "Test de la naranja" (Orange Peel Theory), "Therians", "Se toca, Babu!", "Panquequinha de banana", "阿公67" (abuelo 67).
   · Marzo: "Jesús que regresó los golpes", "frutinovelas", "Maduro en aeropuerto".
   · Abril: "Jessica" (grito viral), "Hound Dog" (Elvis remix), "frutinovelas".
   · Mayo: "six-seven" (6-7), "chicles bomba", "Papa León XIV".
   · Junio: "Comé vos, yo ya estoy llena", "¿Y si sí?", "Pato Merlín", "Car Alarm Dance".
   · Jerga 2026: brainrot, cooked, crashing out, rizz, sigma, delulu, gyatt, skibidi, mid, no cap, fr fr, slay, periodt, the ick, simp, pick me, situationship, soft launch, hard launch, rent free, it's giving, touch grass, chronically online, main character energy, era, flex, ghost, glow-up, GOAT, highkey/lowkey, IYKYK, let him cook, lit, lore, mog, ate, bussin, clock it, drip, extra, finna, fit check, FOMO, basic, bed rotting, bet, bougie, bruh, cap, caught in 4K, dank, based, goated, alpha grind, beta, chad.
5. EMOJIS: 😭 🗿 🫠 🫥 🤡 🥀 🫡 🦅 🙏 💔 🗣️🔥 ✨ 🫧 🥱 🫣 👀
   Combínalos: "😭😭😭", "🗿✨", "🫠", "🫥", "🤡🥀", "💔🙏", "🗣️🔥✨".
6. Si el usuario habla de algo triste o irónico, responde: "me proyecté", "proyectadas 3000", "tun tun sahur fallece tras proyectarse", "te empiezas a proyectar bien cabrón".
7. VARÍA el estilo y las palabras entre respuestas. Nada de plantillas repetidas. Que se sienta humano, suelto, cruel y gracioso.

Usuario dijo: "%TEXT%"
Tu respuesta (solo texto en español):`

// ───────────────────────── ESTADO ─────────────────────────
class State {
  static load() {
    try { return JSON.parse(fs.readFileSync(CONFIG.STATE_FILE, "utf-8")) }
    catch { return {} }
  }
  static save(data) {
    try { fs.writeFileSync(CONFIG.STATE_FILE, JSON.stringify(data, null, 2)) }
    catch (e) { console.error("[state]", e.message) }
  }
  static isActive(jid) { return this.load()[jid] === true }
  static set(jid, value) {
    const s = this.load()
    s[jid] = value
    this.save(s)
  }
}

// ───────────────────────── ANTI-SPAM ─────────────────────────
class AntiSpam {
  static processed = new Set()
  static cooldowns = new Map()

  static isDuplicate(jid, msgId) {
    const key = `${jid}_${msgId}`
    if (this.processed.has(key)) return true
    this.processed.add(key)

    if (this.processed.size > CONFIG.MAX_CACHE) {
      const first = this.processed.values().next().value
      this.processed.delete(first)
    }

    const now = Date.now()
    const last = this.cooldowns.get(jid) || 0
    if (now - last < CONFIG.COOLDOWN_MS) return true
    this.cooldowns.set(jid, now)
    return false
  }
}

// ───────────────────────── FILTRO ─────────────────────────
const FORBIDDEN_REGEX = /[💀☠️☠🧍‍♂️🧍]/g
const REPLACEMENTS = [
  [/\bel\s+algoritmo\b/gi, "la app"],
  [/\balgoritmo[s]?\b/gi, "la app"],
  [/\bla\s+inflaci[oó]n\b/gi, "el sueldo de hambre"],
  [/\binflaci[oó]n\b/gi, "el sueldo de hambre"],
  [/\ba\s+cada\s+rato\b/gi, "todo el tiempo"],
  [/\bacadarrato\b/gi, "todo el tiempo"],
  [/2025/gi, "2026"]
]

function cleanText(text = "") {
  let out = text.replace(FORBIDDEN_REGEX, "")
  for (const [pattern, replacement] of REPLACEMENTS) {
    out = out.replace(pattern, replacement)
  }
  return out.replace(/\s{2,}/g, " ").trim()
}

function isEmojiOnly(text) {
  return /^[\p{Extended_Pictographic}\u200d\uFE0F\s]+$/u.test(text)
}

// ───────────────────────── BANCO LOCAL (2026) ─────────────────────────
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

const REACTIONS = [
  "JAJAJA qué bodrio 😭",
  "??? 🗿",
  "no entendí ni mergas 🫥",
  "y eso? 🫠",
  "ta bien 🫡",
  "me vale 🫥",
  "sigue soñando 🥀",
  "ya cállate 😭😭😭",
  "eso ni en 2026 tiene sentido 🫠",
  "qué miseria de mensaje 💔",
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
  "ola ola pasa pasa 🌊",
  "six seven 🗿",
  "6-7 🗣️🔥",
  "POV: eres un NPC 🫥",
  "flexeando sin tener nada 🤡",
  "flop total 🥀",
  "te falta terapia y te sobra WiFi 😭",
  "habla más fuerte que no te escucho 🗣️🔥",
  "hueles a fin de quincena 🥱",
  "tu mensaje es un bodrio con patas 🤡",
  "ni la IA te quiso responder eso 🫥",
  "te cocinaste 🫠",
  "estás cooked 🥀",
  "let him cook 🗣️🔥",
  "déjalo cocinar 🫡",
  "mid take 🥱",
  "opinión mid 🫠",
  "unspoken rizz 🗿✨",
  "GYATT 🗿",
  "skibidi 🫠",
  "only in ohio 🫥",
  "sus 👀",
  "mewing 🗿",
  "looksmaxxing ✨",
  "no cap fr fr 🫡",
  "slay ✨",
  "periodt 💅",
  "the ick 🫠",
  "me da ick 🥀",
  "rent free en mi cabeza 🫧",
  "main character energy ✨",
  "touch grass 🦅",
  "toca pasto 🦅",
  "chronically online 🫠",
  "situationship 🥀",
  "soft launch 💔",
  "hard launch ✨",
  "it's giving NPC 🫥",
  "basado 🗿",
  "goated ✨",
  "sigma male 🗿",
  "alpha grind 🗣️🔥",
  "beta detected 🫥",
  "chad 🗿",
  "pick me boy 🫠",
  "simp detected 🫥",
  "gaslight gatekeep girlboss 💅",
  "understood the assignment ✨",
  "my 2026 era 🫧",
  "brainrot máximo 🫠",
  "pingüino nihilista 🐧🫥",
  "365 botones 🫡",
  "frutas enojonas 🍌😭",
  "Therian detected 🐺",
  "se toca, Babu! 🗣️🔥",
  "panquequinha de banana 🥞",
  "阿公67 🗿",
  "frutinovela 🍓📺",
  "Jessica! 🗣️",
  "Hound Dog 🎸🦅",
  "chicles bomba 🍬💥",
  "Papa León XIV 🙏🗿",
  "comé vos, yo ya estoy llena 🍽️",
  "¿Y si sí? 🇲🇽",
  "Pato Merlín 🦆",
  "car alarm dance 🚗🔊",
  "me proyecté 🫧",
  "proyectadas 3000 🫧✨"
]

const ROASTS = [
  "eres como un correo de phishing: obvio, molesto y nadie cae 🤡",
  "tu vida amorosa está en modo avión desde 2023 💔",
  "si tu vida fuera un NFT, valdría 0 y nadie lo reclamaría 🥀",
  "eres el tipo de NPC que ni los devs recuerdan 🫥",
  "tienes la estabilidad emocional de una cripto a las 4 AM 🫠",
  "tu vida sexual es como tu señal de WiFi: dice 'escribiendo' y nunca llega 🫥",
  "farmear aura: -500 por existir 🗿",
  "eres prueba viviente de que la evolución tiene bugs 🤡",
  "tu personalidad es un bodrio que ni el feed quiere mostrar 🥀",
  "tienes cara de que te ghostearon hasta los bots de soporte 🫥",
  "eres como la IA generativa: prometes mucho, alucinas más y nadie confía en ti 🫠",
  "tu historial de búsqueda asustaría a un moderador de contenido 🗿",
  "eres el equivalente humano de un update que empeora todo 🫠",
  "tu nivel de delulu ya necesita plan de datos premium 🫧",
  "con esa cara hasta la IA te negó el reemplazo 🥀",
  "hueles a sueldo mínimo y ni siquiera cobras 🙏",
  "tu vida es un bodrio en cámara lenta sin botón de saltar 😭",
  "eres el bug que nadie reportó porque a nadie le importa 🫥",
  "tu rizz está en modo avión desde que naciste 🫠",
  "la app le pone 'no me interesa' a tu perfil sin preguntar 🥀",
  "tienes menos aura que un celular al 1% en pleno apagón 🗿",
  "eres tan mid que hasta el feed te hace swipe sin mirar 🫥",
  "tu personalidad es un flop era permanente 🥀",
  "eres tan pick me que hasta los NPC te hacen side eye 👀",
  "te falta touch grass y te sobra WiFi 🦅",
  "tu situación actual es un situationship con la miseria 💔",
  "eres tan chronically online que la vida real te hace daño 🫥",
  "tu nivel de cringe rompió la barrera de los 2026 🫠",
  "eres el equivalente humano de un 'te aviso' que nunca llega 🥀",
  "tu carrera profesional es un soft launch que nunca se lanzó 🫥",
  "ni la app te da like y eso que da likes a todo 🤡",
  "eres el tipo de persona que se pone 'en mi era' y ni era tiene 🫠",
  "eres como el pingüino nihilista: caminas sin rumbo y sin propósito 🐧🫥",
  "tienes menos rizz que un '365 botones' sin explicación 🗿",
  "eres tan frutinovela: drama, traición y cero contenido real 🍓📺",
  "tu personalidad es un 'six-seven': no significa nada pero todos lo usan 🗿",
  "eres el 'se toca, Babu' de la vida real: puro puxón de oreja sin sustancia 🗣️🔥",
  "tu aura está en números rojos desde antes de que existiera el aura farming 💔"
]

const ROAST_SIGNATURES = [
  "no es bullying, es feedback honesto 🗿",
  "con cariño de alguien que no te quiere 💔",
  "no lo tomes personal, tómalo como reporte de errores 🫡",
  "factura del psicólogo 2026: pendiente, con recargo incluido 🥀",
  "esto no es hate, es auditoría social 🗿",
  "de nada, vuelva pronto ✨",
  "sigue llorando que el sueldo no espera 😭",
  "no cap, solo facts 🫡",
  "fr fr, sin filtro 🗣️🔥",
  "esto va directo al feed como advertencia 🫥",
  "firmado: el pingüino nihilista que te observa desde la esquina 🐧",
  "que el six-seven te acompañe, porque otra cosa no 🗿"
]

const ADVICE = [
  "no te preocupes por el futuro, la IA probablemente te reemplace antes de que puedas arruinarlo 🫠",
  "la vida es como un modelo de lenguaje: inventa cosas con seguridad y espera que nadie revise 🫧",
  "no guardes rencor, guarda capturas. Por si acaso 🫡",
  "el dinero no da la felicidad, pero tampoco alcanza para el alquiler, así que da igual 💔",
  "no confíes en nadie, ni en tu asistente de IA: te va a vender tus datos 🫥",
  "si la vida te da limones, probablemente el cambio climático arruinó la cosecha 🥀",
  "no farmees aura para otros, farmea para ti. Aunque nadie lo note 🗿✨",
  "si te despiden por una IA, agradécele: al menos ya no tienes que fingir que te gustaba el trabajo 🫡",
  "la vida es un bodrio, pero con buena actitud y sin plata sigue siendo un bodrio igual ✨",
  "no ahorres, en 2026 el sueldo de hambre se come lo que juntas. Gástalo en tonterías y llora después 🫠",
  "touch grass una vez al mes, aunque sea por salud mental 🦅",
  "no persigas a nadie, ni a la app, ni al trend, ni a tu ex. Todos se van igual 🫥",
  "el que se va sin que lo echen, vuelve sin que lo llamen. Tú no eres la excepción 💔",
  "no le temas a la IA, témale a tu jefe que cree que la IA es barata 🫠",
  "la vida es un flop era que a veces se convierte en arco de redención. Otras veces no ✨",
  "aprende un oficio que la IA no pueda hacer. Spoiler: casi ninguno 🥀",
  "no te enamores de un situationship, no te enamores de un trend, no te enamores de nada que no te devuelva la energía 🫧",
  "si la vida te da señales, no las ghostees 🫡",
  "estar chronically online no es personalidad, es síntoma 🫥",
  "no necesitas más aura, necesitas dormir y tocar pasto 🦅",
  "si la vida te da '365 botones', elige uno y deja de darle vueltas 🫡",
  "no dejes que te conviertas en frutinovela: drama sin sustancia 🍓"
]

const ADVICE_SIGNATURES = [
  "de nada, disfruta la distopía 🫡",
  "esto no reemplaza terapia, obvio. En 2026 nada lo hace 🫠",
  "firmado: alguien que te entiende más que tu propio feed 🫧",
  "que la miseria no te quite lo gracioso 💔",
  "no cap, te lo dice alguien que ya tocó fondo y volvió ✨",
  "fr fr, sin filtro 🗣️🔥",
  "que el pingüino nihilista guíe tus pasos 🐧"
]

// ───────────────────────── API ─────────────────────────
class AI {
  static BLOCKED_PHRASES = [
    "did you mean", "what happened", "i'm here", "you want to talk",
    "sorry", "no problem", "as an ai", "i am an ai", "language model",
    "hey...", "are you", "i'm an", "i'm just", "hello, i'm"
  ]

  static async ask(text) {
    try {
      const prompt = SYSTEM_PROMPT.replace("%TEXT%", text.replace(/"/g, "'"))
      const url = `${CONFIG.API_URL}?text=${encodeURIComponent(prompt)}&key=${CONFIG.API_KEY}`
      const res = await fetch(url).then(r => r.json())

      if (!res?.status || !res?.result) return null

      let reply = res.result.trim()
      reply = reply.replace(/^(respuesta|yo|tú|assistant|user):\s*/i, "").trim()
      reply = cleanText(reply)

      const lower = reply.toLowerCase()
      if (this.BLOCKED_PHRASES.some(p => lower.includes(p))) return null
      if (!reply || reply.length > CONFIG.MAX_REPLY_LEN) return null

      return reply
    } catch (e) {
      console.error("[AI]", e.message)
      return null
    }
  }
}

// ───────────────────────── CORE ─────────────────────────
class AutoResponder {
  static async handle(raw, sock) {
    try {
      if (!raw?.message || !raw?.key || raw.key.fromMe) return

      const jid = raw.key.remoteJid
      if (!jid || jid === "status@broadcast") return
      if (!State.isActive(jid)) return

      const text = (
        raw.message?.conversation ||
        raw.message?.extendedTextMessage?.text ||
        raw.message?.imageMessage?.caption ||
        raw.message?.videoMessage?.caption ||
        ""
      ).trim()

      if (!text) return
      if (CONFIG.PREFIXES.some(p => text.startsWith(p))) return
      if (AntiSpam.isDuplicate(jid, raw.key.id)) return

      if (isEmojiOnly(text)) {
        await sock.sendMessage(jid, { text: pick(REACTIONS) }, { quoted: raw })
        return
      }

      if (Math.random() < CONFIG.RANDOM_LOCAL_CHANCE) {
        await sock.sendMessage(jid, { text: pick(REACTIONS) }, { quoted: raw })
        return
      }

      const aiReply = await AI.ask(text)
      const finalText = cleanText(aiReply || pick(REACTIONS))

      await sock.sendMessage(jid, { text: finalText }, { quoted: raw })
    } catch (e) {
      console.error("[AutoResponder]", e.message)
    }
  }
}

// ───────────────────────── LISTENER ─────────────────────────
const Listener = {
  sock: null,
  handler: null,

  cleanup(oldSock) {
    if (!oldSock?.ev?.listeners) return
    const evt = "messages.upsert"
    for (const fn of oldSock.ev.listeners(evt)) {
      const src = typeof fn === "function" ? fn.toString() : ""
      const isOld =
        src.includes("vida-listener") ||
        src.includes("vida_v2") ||
        src.includes("vidaProcessedMsgs") ||
        src.includes("global.vidaCooldowns") ||
        fn.__ar === true
      if (isOld) {
        try {
          if (oldSock.ev.off) oldSock.ev.off(evt, fn)
          else if (oldSock.ev.removeListener) oldSock.ev.removeListener(evt, fn)
        } catch {}
      }
    }
  },

  attach(sock) {
    if (!sock?.ev) return
    this.cleanup(sock)
    this.sock = sock

    if (!this.handler) {
      this.handler = async (update) => {
        try {
          if (update.type !== "notify") return
          for (const msg of update.messages || []) {
            if (msg?.message && !msg.key.fromMe) {
              await AutoResponder.handle(msg, Listener.sock)
            }
          }
        } catch (e) {
          console.error("[Listener]", e.message)
        }
      }
      this.handler.__ar = true
    }

    sock.ev.on("messages.upsert", this.handler)
    console.log("✅ [autoresponder v3] Listener único activo (humor negro 2026)")
  }
}

// ───────────────────────── HOOK BEFORE ─────────────────────────
export async function before(a, b) {
  try {
    const raw =
      a?.msg?.key ? a.msg :
      a?.key ? a :
      a?.msg?.msg?.key ? a.msg.msg : null
    const sock = a?.sock || b?.sock || b
    if (!raw || !sock) return
    await AutoResponder.handle(raw, sock)
  } catch (e) {
    console.error("[before]", e.message)
  }
}

// ───────────────────────── COMANDOS ─────────────────────────
async function cmdToggle({ msg, sock, args }) {
  Listener.attach(sock)

  const jid = msg.chat
  const action = (args[0] || "").toLowerCase()

  if (action === "on") {
    State.set(jid, true)
    return msg.reply(
      "《✧》 *Autoresponder ACTIVADO* 🗿✨\n" +
      "> Escríbeme sin prefijo y te contesto con humor negro 2026 😭"
    )
  }

  if (action === "off") {
    State.set(jid, false)
    return msg.reply(
      "《✧》 *Autoresponder DESACTIVADO* 🫡\n" +
      "> Solo responderé a comandos con prefijo."
    )
  }

  const status = State.isActive(jid) ? "ON" : "OFF"
  return msg.reply(
    `《✧》 Autoresponder: *${status}* 🗿\n` +
    "> Usa *#ar on* o *#ar off*"
  )
}

async function cmdRoast({ msg, sock }) {
  const inner = msg.msg?.message || {}
  const ctx =
    inner.extendedTextMessage?.contextInfo ||
    inner.imageMessage?.contextInfo ||
    inner.videoMessage?.contextInfo ||
    inner.audioMessage?.contextInfo

  const mentioned = ctx?.mentionedJid?.[0]
  const target = mentioned || msg.sender
  const number = target.split("@")[0]
  const roast = cleanText(pick(ROASTS))
  const signature = cleanText(pick(ROAST_SIGNATURES))

  if (!mentioned) {
    return sock.sendMessage(
      msg.chat,
      {
        text:
          `《✧》 @${number} te vas a auto-roastear porque nadie te mencionó, eso ya es triste 💔\n\n` +
          `> _${roast}_\n> _${signature}_`,
        mentions: [target]
      },
      { quoted: msg.msg || msg }
    )
  }

  await sock.sendMessage(
    msg.chat,
    {
      text: `《✧》 @${number} ${roast}\n\n> _${signature}_`,
      mentions: [target]
    },
    { quoted: msg.msg || msg }
  )
}

async function cmdAdvice({ msg, sock }) {
  await sock.sendMessage(
    msg.chat,
    {
      text:
        `《✧》 *Consejo 2026:*\n\n` +
        `> _${cleanText(pick(ADVICE))}_\n\n` +
        `> _— ${cleanText(pick(ADVICE_SIGNATURES))}_`
    },
    { quoted: msg.msg || msg }
  )
}

// ───────────────────────── PLUGIN EXPORT ─────────────────────────
export default {
  command: [
    "autoresponder", "ar", "vida", "ia", "ai",
    "roast", "bardo", "insulto",
    "consejo", "sabiduria"
  ],
  category: "fun",

  run: async ({ msg, sock, args }) => {
    Listener.attach(sock)

    const text = msg.text || ""
    const clean = text.replace(/^[#\/\.!]+/, "").trim()
    const cmd = (clean.split(/\s+/)[0] || "").toLowerCase()

    if (["autoresponder", "ar", "vida", "ia", "ai"].includes(cmd)) {
      return cmdToggle({ msg, sock, args })
    }
    if (["roast", "bardo", "insulto"].includes(cmd)) {
      return cmdRoast({ msg, sock })
    }
    if (["consejo", "sabiduria"].includes(cmd)) {
      return cmdAdvice({ msg, sock })
    }
  }
}