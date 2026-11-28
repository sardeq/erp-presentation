import QRCode from './QRCode/index.js'
import levels from './QRCode/QRErrorCorrectLevel.js'

// A four-module white quiet zone lets phone cameras find the symbol on a dark HUD.
export function joinQrSvg(url) {
  const symbol = new QRCode(-1, levels.M)
  symbol.addData(url)
  symbol.make()
  const size = symbol.getModuleCount()
  const side = size + 8
  const dark = []
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (symbol.isDark(row, col)) dark.push(`M${col + 4} ${row + 4}h1v1h-1z`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><rect width="${side}" height="${side}" fill="white"/><path fill="black" d="${dark.join('')}"/></svg>`
}
