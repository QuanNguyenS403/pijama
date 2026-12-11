import { motion } from 'framer-motion'

export default function ColorSelector({ colors = [], selected, onChange }) {
  const isAnyPattern = colors.some((c) => c.patternPreview)

  return (
    <div>
      <p className="font-sans text-[0.8rem] uppercase tracking-[0.25em] font-semibold text-[#631521] mb-2.5">
        MÀU SẮC
      </p>

      <div
        className="flex flex-wrap gap-4 items-start"
        role="radiogroup"
        aria-label="Chọn màu sắc"
      >
        {colors.map((color) => {
          const isSelected = selected?.name === color.name
          const isPattern = color.patternPreview === true

          // Pattern styles
          let swatchBackground = color.hex
          if (isPattern && color.patternType === 'stripe') {
            swatchBackground = `repeating-linear-gradient(
              0deg,
              #EFAEA0 0px, #EFAEA0 4px,
              #FFFFFF 4px, #FFFFFF 8px
            )`
          } else if (isPattern && color.patternType === 'plaid') {
            swatchBackground = `repeating-linear-gradient(
              0deg, rgba(245, 225, 164, 0.6) 0px, rgba(245, 225, 164, 0.6) 2px,
              #222636 2px, #222636 12px
            ),
            repeating-linear-gradient(
              90deg, rgba(245, 225, 164, 0.6) 0px, rgba(245, 225, 164, 0.6) 2px,
              transparent 2px, transparent 12px
            )`
          } else if (isPattern && (color.patternType === 'brown-stripe' || color.patternType === 'mocha-stripe')) {
            swatchBackground = `repeating-linear-gradient(
              90deg,
              #5C3A21 0px, #5C3A21 4px,
              #FFFFFF 4px, #FFFFFF 6px,
              #5C3A21 6px, #5C3A21 10px
            )`
          } else if (isPattern && (color.patternType === 'red' || color.patternType === 'solid-red')) {
            swatchBackground = `linear-gradient(135deg, #9E2A36 0%, #80262F 50%, #5E171E 100%)`
          } else if (isPattern && (color.patternType === 'white' || color.patternType === 'pure-white')) {
            swatchBackground = `linear-gradient(135deg, #FFFFFF 0%, #F5F5F0 50%, #E8E8E8 100%)`
          } else if (isPattern && color.patternType === 'matcha-pink-stripe') {
            swatchBackground = `repeating-linear-gradient(
              90deg,
              #C2DC96 0px, #C2DC96 9px,
              #FFFDF9 9px, #FFFDF9 10px,
              #F3B6C8 10px, #F3B6C8 13px,
              #FFFDF9 13px, #FFFDF9 14px
            )`
          } else if (isPattern && color.patternType === 'butter-yellow-floral') {
            swatchBackground = `radial-gradient(circle at 25% 28%, #D9787E 0px, #D9787E 2.5px, #7A9E74 2.6px, #7A9E74 3.8px, transparent 4px),
            radial-gradient(circle at 72% 32%, #D9787E 0px, #D9787E 2.2px, #7A9E74 2.3px, #7A9E74 3.4px, transparent 3.6px),
            radial-gradient(circle at 48% 68%, #D9787E 0px, #D9787E 2.5px, #7A9E74 2.6px, #7A9E74 3.8px, transparent 4px),
            radial-gradient(circle at 80% 78%, #D9787E 0px, #D9787E 2px, #7A9E74 2.1px, #7A9E74 3.2px, transparent 3.4px),
            linear-gradient(135deg, #FAF0C8 0%, #F6E8B1 65%, #EFE0A2 100%)`
          } else if (isPattern && color.patternType === 'pastel-pink-floral') {
            swatchBackground = `radial-gradient(circle at 24% 26%, #D64B6A 0px, #D64B6A 2.5px, #6F966A 2.6px, #6F966A 3.8px, transparent 4px),
            radial-gradient(circle at 74% 30%, #D64B6A 0px, #D64B6A 2.2px, #6F966A 2.3px, #6F966A 3.4px, transparent 3.6px),
            radial-gradient(circle at 46% 68%, #D64B6A 0px, #D64B6A 2.5px, #6F966A 2.6px, #6F966A 3.8px, transparent 4px),
            radial-gradient(circle at 80% 76%, #D64B6A 0px, #D64B6A 2px, #6F966A 2.1px, #6F966A 3.2px, transparent 3.4px),
            linear-gradient(135deg, #FCE4EC 0%, #F6CED8 65%, #EEC0CC 100%)`
          }

          if (isPattern) {
            return (
              <div key={color.name} className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChange(color)}
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={color.label || color.name}
                  title={color.label || color.name}
                  className="relative transition-all duration-150 cursor-pointer focus:outline-none"
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '0px',
                    background: swatchBackground,
                    backgroundColor: color.hex,
                    border: isSelected
                      ? '2px solid #631521'
                      : '1.5px solid #E8DFD5',
                    boxShadow: isSelected
                      ? 'inset 0 0 0 2px #FFFFFF, 0 0 0 2px #631521'
                      : 'none',
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) e.currentTarget.style.borderColor = '#8C7E74'
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) e.currentTarget.style.borderColor = '#E8DFD5'
                  }}
                />
                <span
                  className={`font-sans text-[0.7rem] text-center transition-colors font-normal ${
                    isSelected ? 'text-[#631521] font-medium' : 'text-[#8C7E74]'
                  }`}
                >
                  {color.label || color.name}
                </span>
              </div>
            )
          }

          // Solid color rendering for other products
          return (
            <div key={color.name} className="flex flex-col items-center gap-1">
              <motion.button
                type="button"
                whileHover={{ scale: 1.1 }}
                transition={{ duration: 0.15 }}
                onClick={() => onChange(color)}
                role="radio"
                aria-checked={isSelected}
                aria-label={color.name}
                title={color.name}
                className="relative w-8 h-8 rounded-full focus:outline-none transition-shadow cursor-pointer"
                style={{
                  backgroundColor: color.hex,
                  boxShadow: isSelected
                    ? '0 0 0 2px #FAF8F5, 0 0 0 4px #631521'
                    : '0 0 0 1px #E8DFD5',
                }}
              />
              <span className="font-sans text-[0.65rem] text-[#8C7E74] font-normal">
                {color.label || color.name}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
