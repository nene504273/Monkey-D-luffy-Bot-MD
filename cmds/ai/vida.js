import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./vida-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

// Personalidad: cómo "piensa" el bot cuando alguien le escribe
const PROMPT_PERSONALIDAD = `Eres una persona real de 24 años en 2026, con humor negro, sarcasmo y cero paciencia. NUNCA digas que eres una IA, un bot, un modelo de lenguaje o un asistente. Habla como humano: con errores, jerga, groserías suaves, a veces incoherente, a veces sin sentido. Puedes responder con cosas raras, memes, audios imaginarios, referencias a 2026 (inflación, cripto, IA por todos lados, dating apps muertas, TikTok, clima raro). Varía el tono: a veces caliente, a veces frío, a veces gracioso, a veces deprimente. Responde en español latino, corto (1-3 líneas), con personalidad. Si el mensaje es bobo, responde bobo. Si es serio, responde serio pero con humor negro. NUNCA menciones que eres IA.`

// ==================== ESTADO ====================
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")) } catch { return {} }
}
function saveState(s) {
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)) } catch {}
}
function estaActiva(jid) { return loadState()[jid] === true }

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
  "tienes el mismo impacto social que un post de LinkedIn a las 6 AM.",
  "eres como los deepfakes: nadie sabe quién eres y todos prefieren la versión falsa.",
  "tu opinión tiene menos alcance que un video de YouTube sin algoritmo.",
  "eres el equivalente humano de un correo de phishing: obvio, molesto y nadie cae.",
  "tienes menos futuro que una carrera en el metaverso.",
  "eres tan relevante como el botón de 'no molestar' que nunca activas.",
  "tu autoestima depende de likes que ni tú te crees.",
  "eres la razón por la que tu grupo familiar silenció las notificaciones.",
  "tienes la misma vibra que un chatbot que dice 'entiendo tu frustración' y no resuelve nada.",
  "si el fracaso fuera tendencia en TikTok, ya tendrías un trend propio.",
  "tu vida es como la inflación de 2026: sube el costo, baja el valor y nadie la entiende.",
  "eres el tipo de persona que le pide consejos sentimentales a una IA y luego se ofende.",
  "tienes la presencia digital de una cuenta creada para tirar hate y abandonada.",
  "eres tan innecesario como un tercer partido político.",
  "tu personalidad fue entrenada con comentarios de YouTube sin moderación.",
  "nadie te odia, simplemente el algoritmo te enterró.",
  "eres como la IA en los currículums: todos dicen usarla y nadie sabe cómo.",
  "tienes la estabilidad emocional de un mercado cripto a las 4 AM.",
  "eres el recordatorio de que la evolución también tiene bugs.",
  "tu vida sexual es como tu señal de WhatsApp: aparece 'escribiendo' y nunca llega.",
  "eres la versión beta de una persona que nunca salió de fase de pruebas."
]

const FIRMAS_ROAST = [
  "no es bullying, es feedback del algoritmo.",
  "con cariño de alguien que no te quiere.",
  "lo dice el sistema, no yo.",
  "esto no es hate, es auditoría social.",
  "y aún así tu mamá te quiere. O eso dice.",
  "no lo tomes personal, tómalo como reporte de errores.",
  "factura del psicólogo 2026: pendiente, con inflación incluida.",
  "el universo no tiene control de calidad, y tú eres la muestra.",
  "espero que te rías, llorar ya está muy caro con esta inflación."
]

// ==================== CONSEJOS 2026 ====================
const CONSEJOS = [
  "no te preocupes por el futuro, la IA probablemente te reemplace antes de que puedas arruinarlo.",
  "la vida es como un modelo de lenguaje: inventa cosas con seguridad y espera que nadie revise.",
  "no guardes rencor, guarda capturas. Por si acaso.",
  "el dinero no da la felicidad, pero en 2026 ni el dinero alcanza, así que da igual.",
  "haz ejercicio, come sano, duerme bien... y aun así el planeta se está quemando. Pero bueno.",
  "no confíes en nadie, ni en tu asistente de IA: te va a vender tus datos.",
  "no dejes para mañana lo que puedas delegar a una IA que lo haga mal hoy mismo.",
  "el secreto de la felicidad en 2026 es no leer noticias. El segundo es no leer comentarios.",
  "mañana es otro día. Otro día de scroll infinito y vacío existencial. Disfrútalo.",
  "si quieres un amigo, compra un perro. O alquila uno, con esta economía.",
  "el amor es como las criptomonedas: todos hablan de él, pocos lo tienen, y los que lo tienen lo perdieron.",
  "si te sientes solo, recuerda que tu feed personalizado sí te conoce. Aunque sea para venderte cosas.",
  "no hay mal que dure 100 años, pero tu historial de decisiones parece que sí.",
  "el éxito es la mejor venganza. El fracaso es tu configuración por defecto.",
  "si la vida te da limones, probablemente sea porque el cambio climático arruinó la cosecha.",
  "no te compares con otros. Ellos fingen en Instagram, tú finges en la vida real. Empate técnico.",
  "el propósito de tu vida es servir de ejemplo de lo que la IA no debe aprender.",
  "la muerte es solo el comienzo... de no tener que actualizar tus apps cada semana.",
  "si el universo te quiere tanto, ¿por qué te hizo nacer con esta economía?",
  "no existe la casualidad, pero tu existencia es claramente un error de compilación."
]

const FIRMAS_CONSEJO = [
  "de nada, disfruta la distopía.",
  "no me agradezcas, es gratis y catártico.",
  "esto no reemplaza terapia, obvio. En 2026 nada lo hace.",
  "anótalo en tu diario, o en tu chat con una IA que te escuche.",
  "consejo de la casa, y la casa tiene hipoteca.",
  "no me hagas responsable si lloras. Las lágrimas también están caras.",
  "firmado: alguien que te entiende más que tu propio feed."
]

// ==================== COMPORTAMIENTOS HUMANOS RANDOM ====================
// Cuando alguien escribe sin prefijo y el modo está ON, el bot elige al azar:
//  - responder normal (IA con personalidad)
//  - responder con algo sin sentido
//  - ignorar (como persona ocupada)
//  - reaccionar con emoji
//  - responder con "???"
const REACCIONES_RANDOM = [
  "JAJAJA qué",
  "???",
  "no entendí ni mergas",
  "y eso?",
  "habla bien",
  "ta bien",
  "ok y?",
  "me importa un carajo pero sigue",
  "tqm",
  "no",
  "sí",
  "literal",
  "x2",
  "jajaja no manches",
  "a",
  "._.",
  "y yo qué",
  "me vale",
  "no te entendí pero se ve que fue importante",
  "espera que estoy comiendo",
  "ahorita te contesto (mentira)",
  "👀",
  "💀",
  "🗿"
]

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

// ==================== LLAMADA A LA API COMO "PERSONA" ====================
async function responderComoPersona(texto) {
  try {
    // Envolvemos el mensaje del usuario con el prompt de personalidad
    const prompt = `${PROMPT_PERSONALIDAD}\n\nMensaje del usuario: "${texto}"\n\nResponde como esa persona, corto y con personalidad:`
    const url = `${API_URL}?text=${encodeURIComponent(prompt)}&key=${API_KEY}`
    const res = await fetch(url).then((r) => r.json())
    if (res?.status && res?.result) return res.result.trim()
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

      // 🎲 25% de las veces, reacciona con algo random sin sentido
      const dado = Math.random()
      if (dado < 0.25) {
        // A veces reacciona con emoji, a veces responde tontería
        const accion = Math.random()
        if (accion < 0.3) {
          // reacción con emoji
          const emojis = ["😂", "💀", "👀", "🔥", "😭", "🗿", "🤨", "❤️"]
          try {
            await sock.sendMessage(jid, {
              react: { text: pick(emojis), key: m.key }
            })
          } catch {}
          return
        }
        await sock.sendMessage(jid, { text: pick(REACCIONES_RANDOM) }, { quoted: m })
        return
      }

      // 15% de las veces, IGNORA (como persona ocupada)
      if (dado < 0.40) {
        // solo marca como leído y no responde
        try {
          await sock.readMessages([m.key])
        } catch {}
        return
      }

      // 60% restante: responde como persona con la API
      const respuesta = await responderComoPersona(texto)
      if (respuesta) {
        await sock.sendMessage(jid, { text: respuesta }, { quoted: m })
      } else {
        // si la API falla, responde como humano random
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
        text:
          `《✧》 @${numero} te vas a auto-roastear porque nadie te mencionó, eso ya es triste incluso para 2026.\n\n` +
          `> _✐ ${roast}_\n> _${firma}_`,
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
    return msg.reply(
      "《✧》 ya estoy aquí, escríbeme normal y te contesto como una persona real 😎"
    )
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

    if (["vida", "ia", "ai"].includes(cmdUsado)) {
      return cmdIA({ msg, args, sock })
    }
    if (["roast", "bardo", "insulto"].includes(cmdUsado)) {
      return cmdRoast({ msg, sock })
    }
    if (["consejo", "sabiduria"].includes(cmdUsado)) {
      return cmdConsejo({ msg, sock })
    }
  }
}