import fs from "fs"
import fetch from "node-fetch"

// ==================== CONFIG ====================
const API_URL = "https://api.alyacore.xyz/ai/chatgpt"
const API_KEY = "LUFFY-FIX67"
const STATE_FILE = "./vida-state.json"
const PREFIJOS = ["#", "/", ".", "!"]

// ==================== ESTADO PERSISTENTE ====================
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")) } catch { return {} }
}
function saveState(s) {
  try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)) } catch {}
}
function estaActiva(jid) {
  return loadState()[jid] === true
}

// ==================== CONTENIDO ====================
const ROASTS = [
  "eres como el cilantro: no a todos les gustas y a algunos les das alergia.",
  "tienes el carisma de un semáforo en rojo a las 3 AM.",
  "tu vida amorosa es como el wifi del vecino: todos saben que existe pero nadie la usa.",
  "eres la prueba viviente de que se puede respirar y escribir al mismo tiempo.",
  "si la inteligencia fuera streaming, tú estarías en el plan gratis con anuncios.",
  "tienes la energía de un lunes por la mañana: nadie te quiere cerca.",
  "eres como el mensaje de 'te llamo luego': nunca se cumple.",
  "eres la razón por la que el shampoo trae instrucciones.",
  "si fueras un sabor de helado, serías agua.",
  "tu lado más brillante es cuando apagas la luz.",
  "tu voz interior tiene el volumen de una alarma que ya no sirve.",
  "tienes el mismo efecto que un grupo familiar de WhatsApp: mucho ruido y cero utilidad."
]

const FIRMAS_ROAST = [
  "no es odio, es diagnóstico gratis.",
  "con cariño, obvio.",
  "lo digo por tu bien, aunque no lo parezca.",
  "terapia es más caro, así que aquí estoy.",
  "y aún así te quiero, no te preocupes.",
  "no lo tomes personal... o sí, da igual.",
  "esto sale más barato que el psiquiatra."
]

const CONSEJOS = [
  "no te preocupes por el mañana, alguien más se va a preocupar por ti cuando ya no estés.",
  "la vida es como un examen sorpresa: nunca estudiaste y siempre repruebas.",
  "no guardes rencor, guarda pruebas.",
  "el dinero no da la felicidad, pero la pobreza tampoco.",
  "haz ejercicio, come sano, duerme bien... total, igual te vas a morir.",
  "no confíes en nadie, ni en tu sombra: a veces desaparece.",
  "no dejes para mañana lo que puedas dejar para nunca.",
  "el secreto de la felicidad es la ignorancia. Tú ya vas por buen camino.",
  "mañana es otro día. Otro día para arruinarlo."
]

const FIRMAS_CONSEJO = [
  "de nada.",
  "no me agradezcas, es gratis.",
  "esto no reemplaza terapia, obvio.",
  "anótalo en tu diario.",
  "consejo de la casa.",
  "no me hagas responsable."
]

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

// ==================== LISTENER AUTO-ENGANCHADO ====================
// Se adjunta al socket la primera vez que corre un comando de este plugin.
const attachedSocks = new WeakSet()

function attachListener(sock) {
  if (!sock?.ev || attachedSocks.has(sock)) return
  attachedSocks.add(sock)
  console.log("✅ [vida] Listener IA enganchado al socket")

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

      const url = `${API_URL}?text=${encodeURIComponent(texto)}&key=${API_KEY}`
      const res = await fetch(url).then((r) => r.json())

      if (res?.status && res?.result) {
        await sock.sendMessage(jid, { text: res.result }, { quoted: m })
      } else {
        await sock.sendMessage(
          jid,
          { text: "《✧》 La IA no respondió. Intenta de nuevo." },
          { quoted: m }
        )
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
          `《✧》 @${numero} te vas a auto-roastear porque nadie te mencionó, eso ya es triste.\n\n` +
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
    { text: `《✧》 *Consejo del día:*\n\n> _${consejo}_\n\n> _—— ${firma}_` },
    { quoted: msg.msg || msg.message || msg }
  )
}

async function cmdIA({ msg, args, sock }) {
  const jid = msg.chat
  const accion = (args[0] || "").toLowerCase()
  const state = loadState()

  if (accion === "on") {
    state[jid] = true
    saveState(state)
    return msg.reply(
      "《✧》 *Modo vida propia ACTIVADO*.\n\n> _Escríbeme sin prefijo y te responderé con IA._"
    )
  }
  if (accion === "off") {
    state[jid] = false
    saveState(state)
    return msg.reply(
      "《✧》 *Modo vida propia DESACTIVADO*.\n\n> _Vuelvo a funcionar solo con comandos._"
    )
  }
  const estado = state[jid] ? "ON" : "OFF"
  return msg.reply(
    `《✧》 Modo vida propia: *${estado}*\n\n> _Usa *#vida on* o *#vida off*._`
  )
}

// ==================== PLUGIN PRINCIPAL ====================
export default {
  command: ["vida", "ia", "ai", "roast", "bardo", "insulto", "consejo", "sabiduria"],
  category: "fun",
  run: async ({ msg, sock, args }) => {
    // ⚡ ENGANCHE CLAVE: la primera vez que corra cualquier comando,
    // el listener de IA queda escuchando todos los mensajes del bot.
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