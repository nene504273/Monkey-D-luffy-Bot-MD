import db from "#db"
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { exec } from 'child_process'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

async function reloadCommands(dir = path.join(__dirname, '..')) {
  const commandsMap = new Map()
  const errors = [] // Array para guardar errores

  async function readCommands(folder) {
    const files = fs.readdirSync(folder)
    for (const file of files) {
      const fullPath = path.join(folder, file)
      if (fs.lstatSync(fullPath).isDirectory()) {
        await readCommands(fullPath)
      } else if (file.endsWith('.js')) {
        try {
          const { default: cmd } = await import(fullPath + '?update=' + Date.now())
          if (cmd?.command) {
            cmd.command.forEach((c) => {
              commandsMap.set(c.toLowerCase(), cmd)
            })
          }
        } catch (err) {
          // Guardamos el error en lugar de solo imprimirlo en consola
          errors.push(`❌ *${file}*: ${err.message.split('\n')[0]}`)
          console.error(`Error recargando comando ${file}:`, err)
        }
      }
    }
  }

  await readCommands(dir)
  global.comandos = commandsMap
  return errors // Devolvemos los errores
}

export default {
  command: ['fix', 'update'],
  isOwner: true,
  run: async ({ msg, sock }) => {
    exec('git pull', async (error, stdout, stderr) => {
      // Recargamos y capturamos los errores
      const reloadErrors = await reloadCommands(path.join(__dirname, '..'))

      let msg2 = ''
      if (stdout.includes('Already up to date.')) {
        msg2 = 'ꕥ *Estado:* Todo está actualizado'
      } else {
        msg2 = `*Actualización completada*\n\n${stdout}`
      }

      // Si hubo errores al recargar, los mostramos en el chat
      if (reloadErrors.length > 0) {
        msg2 += `\n\n⚠️ *Errores al recargar comandos:*\n${reloadErrors.join('\n')}`
      }

      await sock.sendMessage(msg.key.remoteJid, { text: msg2 }, { quoted: msg })
    })
  }
}