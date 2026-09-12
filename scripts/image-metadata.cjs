const fs = require('node:fs')
const sharp = require('sharp')

// Read JPEG marker headers directly: inventory must never decode a 48 MP image
// on the orchestration server, or retain native decoder memory for thousands of files.
function jpegMetadata(file) {
  const fd = fs.openSync(file, 'r')
  const length = fs.fstatSync(fd).size
  function read(offset, size) {
    if (size < 0 || offset < 0 || offset + size > length) throw new Error('Cabeçalho JPEG truncado')
    const bytes = Buffer.alloc(size)
    if (fs.readSync(fd, bytes, 0, size, offset) !== size) throw new Error('Leitura JPEG incompleta')
    return bytes
  }
  try {
    if (read(0, 2).readUInt16BE() !== 0xffd8) throw new Error('Assinatura JPEG inválida')
    let offset = 2, width, height, orientation = 1, markers = 0
    while (offset < length && markers++ < 10000) {
      let marker = read(offset++, 1)[0]
      if (marker !== 255) throw new Error('Marcador JPEG inválido')
      do { marker = read(offset++, 1)[0] } while (marker === 255)
      if (marker === 0xda || marker === 0xd9) break
      if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue
      const size = read(offset, 2).readUInt16BE()
      if (size < 2 || offset + size > length) throw new Error('Segmento JPEG inválido')
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        if (size < 8) throw new Error('Dimensões JPEG truncadas')
        const dimensions = read(offset + 2, 5)
        height = dimensions.readUInt16BE(1)
        width = dimensions.readUInt16BE(3)
      }
      if (marker === 0xe1 && size >= 16) {
        const segment = read(offset + 2, size - 2)
        if (segment.subarray(0, 6).equals(Buffer.from('Exif\0\0'))) {
          const tiff = segment.subarray(6)
          const endian = tiff.toString('ascii', 0, 2)
          if (!['II', 'MM'].includes(endian)) throw new Error('EXIF inválido')
          const u16 = p => endian === 'II' ? tiff.readUInt16LE(p) : tiff.readUInt16BE(p)
          const u32 = p => endian === 'II' ? tiff.readUInt32LE(p) : tiff.readUInt32BE(p)
          if (u16(2) !== 42) throw new Error('EXIF inválido')
          const ifd = u32(4)
          const count = u16(ifd)
          if (ifd + 2 + count * 12 > tiff.length) throw new Error('EXIF truncado')
          for (let i = 0; i < count; i++) {
            const p = ifd + 2 + i * 12
            if (u16(p) === 0x112 && u16(p + 2) === 3 && u32(p + 4) === 1) orientation = u16(p + 8)
          }
        }
      }
      offset += size
    }
    if (!width || !height || width * height > 150000000) throw new Error('Dimensões ausentes ou acima de 150 MP')
    if (orientation < 1 || orientation > 8) orientation = 1
    return { format: 'jpeg', width, height, orientation }
  } finally { fs.closeSync(fd) }
}

async function imageMetadata(file) {
  if (/\.jpe?g$/i.test(file)) return jpegMetadata(file)
  const image = sharp(file, { limitInputPixels: 150000000 })
  try { return await image.metadata() }
  finally { image.destroy() }
}

module.exports = { jpegMetadata, imageMetadata }
