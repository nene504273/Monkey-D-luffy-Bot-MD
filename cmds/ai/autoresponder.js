import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./autoresponder-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

// ==================== LISTA BLANCA: EMOJIS OFICIALES 2026 ====================
// Solo estos emojis pasarán el filtro. Basados en tendencias Ene-Dic 2026.
const EMOJIS_2026_WHITELIST = [
  "😭", "🗿", "🫠", "🫥", "🤡", "🥀", "🫡", "🦅", "🙏", "💔", 
  "🗣️", "🔥", "✨", "🫧", "🥱", "🫣", "😔", "🫨", "🫰", "🫶", 
  "🚽", "📉", "🍔", "🌊", "📺", "🧮", "🌱", "🧠", "💥", "🐺", 
  "📱", "🍽️", "🏛️", "🚫", "🥤", "🐦", "📸", "👻", "💡", "🚿", 
  "🚀", "🖼️", "💻", "🎮", "🌍", "🏠", "🧘", "👁️", "💸", "📼", 
  "🪦", "⏱️", "🌳", "🤖", "🔇", "👀", "🤌", "🫦", "🧢", "🧿"
]

// Prompt: Humor 100% 2026 (Enero - Diciembre)
const PROMPT = `Actúa como una persona real de 24 años viviendo en 2026 (todo el año).
NUNCA menciones que eres IA.
REGLAS ESTRICTAS 2026:
1. Idioma: Español latino callejero.
2. Longitud: 1 o 2 líneas máximo.
3. PROHIBIDO: Calaveras (💀), personas paradas (🧍), signos de interrogación raros (❓, ⁉️).
4. TEMÁTICA: Usa solo memes vigentes en 2026: "proyectarse", "rizz", "sigma", "gyatt", "ohio", "fanum tax", "let him cook", "it's so over", "we're so back", "hawk tuah", "very demure", "roman empire", "girl dinner", "boy math", "touch grass", "NPC streaming", "brainrot", "mewing", "looksmaxxing".
5. EMOJIS: Usa EXCLUSIVAMENTE emojis de la lista 2026 (😭, 🗿, 🫠, 🫥, 🤡, 🥀, etc.). Nada de emojis viejos o raros.
6. TONO: Cínico, sin paciencia, humor negro pero creativo. No uses "cariño" ni "amor es tan corto". Usa "bro", "parce".
7. NO repitas frases. Sé impredecible.
Usuario dijo: "%TEXT%"
Tu respuesta (solo texto limpio 2026):`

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

// ==================== FILTRO SUPER ESTRICTO 2026 ====================
function limpiarProhibidos(texto) {
  let limpio = texto

  // 1. Eliminar palabras prohibidas o pasadas de moda
  limpio = limpio.replace(/\bel\s+algoritmo\b/gi, "la app")
  limpio = limpio.replace(/\balgoritmo[s]?\b/gi, "la app")
  limpio = limpio.replace(/\binflación\b/gi, "los precios")
  limpio = limpio.replace(/\bcariño\b/gi, "bro")
  limpio = limpio.replace(/\bamor es tan corto\b/gi, "la vida es corta")
  
  // Eliminar referencias a años anteriores si la IA las menciona por error
  limpio = limpio.replace(/202[0-4]/g, "2026") 

  // 2. Eliminar emojis prohibidos explícitos
  limpio = limpio.replace(/[💀☠️☠🧍‍♂️🧍]/g, "")

  // 3. ELIMINAR SIGNOS DE INTERROGACIÓN RAROS (❓, ⁉️, ❔)
  limpio = limpio.replace(/[❓⁉️❔\?]{2,}/g, "") 
  limpio = limpio.replace(/❓/g, "") 
  limpio = limpio.replace(/⁉️/g, "") 
  limpio = limpio.replace(/❔/g, "")

  // 4. FILTRO BLANCO DE EMOJIS 2026 (CRUCIAL)
  // Esta función recorre el texto y SOLO deja los emojis que están en EMOJIS_2026_WHITELIST
  limpio = limpio.replace(/[\p{Extended_Pictographic}\u200d\uFE0F]/gu, (match) => {
    return EMOJIS_2026_WHITELIST.includes(match) ? match : ""
  })

  // 5. Limpieza final de espacios dobles
  limpio = limpio.replace(/\s{2,}/g, " ").trim()

  return limpio
}

// ==================== RESPUESTAS LOCALES (ESTILO 2026) ====================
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
  "qué mensaje más random 💔",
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
  "ni la IA te quiso responder eso 🫥",
  "skibidi toilet te manda saludos 🚽",
  "rizz negativo: detectado 📉",
  "muy ohio de tu parte 🗿",
  "eso es fanum tax de atención 🍔",
  "let him cook... pero quemó la cocina 🔥",
  "it's so over para ti 🫡",
  "we're so back... pero nunca te fuiste 🫠",
  "muy hawk tuah de tu parte 🗿",
  "very demure, very cagy 🫶",
  "tu roman empire es que nadie te pela 🏛️",
  "girl dinner nivel: vacío existencial 🍽️",
  "boy math: si no contesto, no existo 🧮",
  "touch grass urgente 🌱",
  "NPC streaming tu vida en vivo 📺",
  "brainrot máximo alcanzado 🧠💥",
  "estás haciendo mewing o solo cerraste la boca? 🫠",
  "looksmaxxing fallido 📉",
  "sigma male grindset: llorar en silencio 🐺",
  "gyatt... de la decepción 😔",
  "eso es más cringe que un boomer en TikTok 📱",
  "la vida es corta y tu mensaje largo 💔",
  "bro, eso fue un bodrio épico 🥀",
  "proyectadas nivel: terapia obligatoria 🫧",
  "te proyectaste tan fuerte que hasta yo lo sentí 🫠",
  "qué bodrio, por favor 🙏",
  "esa miseria huele a lunes 🥀",
  "la vida es corta como tu atención 📱",
  "bro, deja de proyectarte 🫧✨",
  "bodrio detector activado 🚨",
  "me proyecté leyendo eso 🫠",
  "tun tun sahur: 'me proyecté y morí' 🥀",
  "proyectadas 5000: edición premium 🫧💔",
  "qué miseria más aesthetic ✨",
  "bodrio con estilo, al menos 🗿",
  "la vida es corta... como tu paciencia 💔",
  "bro, eso no es contenido, es un bodrio 🫥",
  "te proyectaste bien feo 🫠",
  "miseria nivel: factura de luz 💡",
  "proyectadas hasta en la ducha 🚿",
  "bodrio approved by TikTok 📱",
  "la vida es corta que ya te aburriste 🥱"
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
  "eres el bug que nadie reportó porque a nadie le importa 🫥",
  "tienes menos rizz que un árbol en Ohio 🌳",
  "tu carisma es tan bajo que hasta los NPCs te ignoran 🫥",
  "eres la razón por la que existe el botón de 'silenciar' 🔇",
  "tu personalidad es tan genérica que hasta ChatGPT te confunde 🤖",
  "eres como un video de 2019: nadie lo ve, nadie lo recuerda 📼",
  "tienes la misma energía que un meme muerto en 2024 🪦",
  "tu presencia es tan incómoda como un anuncio de 30 segundos ⏱️",
  "eres el equivalente humano de un 'skip ad' que no funciona 🚫",
  "tu nivel de cringe hace que el Grimace Shake parezca normal 🥤",
  "eres más olvidable que un tweet de 2021 🐦",
  "tienes la misma relevancia que un filtro de Instagram en 2026 📸",
  "eres la persona que las apps marcan como 'usuario fantasma' 👻",
  "tu vida es un bodrio tan grande que necesita su propio reality show 📺",
  "la vida es corta... como tus relaciones 💔",
  "bro, hasta tu sombra te ghostea 🫥",
  "te proyectas tanto que ya no sabes quién eres 🫧",
  "eres el bodrio humano que TikTok recomienda por error 🤡",
  "tun tun sahur fallece tras intentar roastear tu personalidad 🥀",
  "proyectadas nivel: crisis existencial permanente 🫠",
  "tu vida amorosa es tan corta que ni el meme aplica 💔",
  "bro, eres un bodrio con patas y sin dirección 🫥",
  "me proyecté pensando en lo triste que es tu vida 🫧✨",
  "eres tan irrelevante que hasta 'proyectarse' te ignora 🗿",
  "qué miseria de existencia, por favor 🙏",
  "bodrio certificado por la NASA 🚀",
  "la vida es corta como tu autoestima 📉"
]

const FIRMAS_ROAST = [
  "no es bullying, es feedback honesto 🗿",
  "con bro de alguien que no te quiere 💔",
  "no lo tomes personal, tómalo como reporte de errores 🫡",
  "factura del psicólogo 2026: pendiente, con intereses incluidos 🥀",
  "esto no es hate, es auditoría social 🗿",
  "de nada, vuelva pronto ✨",
  "sigue llorando que la vida no espera 😭",
  "firmado: tu futuro ex que aún no conoces 💔",
  "con bro de quien ya te olvidó 🫥",
  "esto duele más que ver tu historial de búsqueda 🫠",
  "firmado: el bodrio que te entiende mejor que tú 🥀",
  "con bro de tu proyección más oscura 🫧",
  "la vida es corta, pero este roast es eterno 💔",
  "bro, esto es por tu bien... probablemente 🗿"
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
  "no ahorres, en 2026 los precios suben más rápido que tu ansiedad. Gástalo en tonterías y llora después 🫠",
  "si sientes que no encajas, probablemente sea porque naciste en la generación equivocada. O en el planeta equivocado 🌍",
  "tu trabajo soñado ya no existe, pero hay apps que te pagan 3 pesos por ver anuncios. Empieza a scrollear 💸",
  "invierte en terapia: en 2026 es más barato que comprar una casa. Y más necesario 🏠",
  "no busques el amor en apps: están diseñadas para mantenerte soltero y pagando premium 💔",
  "la meditación ayuda, pero no tanto como tener un trust fund. Pregunta a tus abuelos millonarios 🧘",
  "si todo te sale mal, recuerda: al menos no eres un NFT abandonado en una wallet olvidada 🖼️",
  "aprende a codear: en 2026 hasta los perros tienen portafolios de GitHub. Y consiguen más trabajo que tú 💻",
  "si sientes que eres un NPC, al menos hazlo con estilo. Pide un aumento... aunque sea de mentiritas 🎮",
  "la vida es corta, así que no pierdas tiempo en relaciones que no valen la pena 💔",
  "bro, la vida es un bodrio: acéptalo y ríete de ello 🫠",
  "si te proyectas mucho, al menos proyéctate con estilo ✨",
  "qué miseria de consejo, pero es lo que hay 🙏",
  "bodrio tip: si algo puede salir mal, probablemente saldrá peor 🗿",
  "tun tun sahur dice: no te proyectes, mejor duerme 🫧",
  "proyectadas nivel: acepta que necesitas ayuda 🫡",
  "la vida es corta como tu paciencia para leer esto 💔"
]

const FIRMAS_CONSEJO = [
  "de nada, disfruta la distopía 🫡",
  "esto no reemplaza terapia, obvio. En 2026 nada lo hace 🫠",
  "firmado: alguien que te entiende más que tu propio feed 🫧",
  "que la miseria no te quite lo gracioso 💔",
  "con bro de tu conciencia digital 🫥",
  "esto vale más que tu plan de pensiones 📉",
  "firmado: el sistema que te vigila 👁️",
  "con bro de quien ya se rindió 🥀",
  "esto es lo más cercano a sabiduría que vas a obtener hoy ✨",
  "firmado: tu proyección más honesta 🫧",
  "la vida es corta, pero este consejo es largo 💔",
  "bro, esto es gratis. Aprovecha 🗿",
  "bodrio wisdom: la vida es un bodrio, disfrútalo 🫠"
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
    
    // APLICAR FILTRO ESTRICTO 2026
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
  console.log("✅ [autoresponder] Listener 2026 Enganchado (Filtro Blanco Activo)")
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
    return msg.reply("《✧》 *Autoresponder ACTIVADO* 🗿✨\n> Modo 2026: Ene-Dic. Sin símbolos raros. 😭")
  }

  if (accion === "off") {
    state[jid] = false
    saveState(state)
    return msg.reply("《✧》 *Autoresponder DESACTIVADO* 🫡\n> Solo comandos con prefijo.")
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