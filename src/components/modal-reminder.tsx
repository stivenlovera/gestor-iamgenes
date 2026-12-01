import { useEffect, useState } from 'react'

interface ModalReminderProps {
    onClose: () => void
}

// Términos de encuadre/cámara (en inglés, como se escriben en el prompt) con su traducción.
const TERMS: { en: string, es: string }[] = [
    { en: 'from above', es: 'desde arriba' },
    { en: 'from below', es: 'desde abajo' },
    { en: 'view from above', es: 'vista desde arriba' },
    { en: 'view from below', es: 'vista desde abajo' },
    { en: 'low angle', es: 'ángulo bajo' },
    { en: 'high angle', es: 'ángulo alto' },
    { en: 'long angle', es: 'ángulo amplio' },
    { en: 'dutch angle', es: 'ángulo holandés' },
    { en: 'cowboy shot', es: 'toma de vaquero' },
    { en: 'close-up', es: 'primer plano' },
    { en: 'focus on', es: 'foco' },
    { en: 'full body', es: 'cuerpo completo' },
    { en: 'portrait', es: 'retrato' },
    { en: 'extremely close up', es: 'primer plano extremo' },
    { en: 'head out of frame', es: 'cabeza fuera de encuadre' },
]

// Multiplicadores para escalar la resolución (upscale).
// De x1.3 a x3 en pasos de 0.05 (se trabaja en centésimas para evitar decimales como 1.3500000000000001).
const SCALES = Array.from({ length: (300 - 130) / 5 + 1 }, (_, index) => (130 + index * 5) / 100)

// Resoluciones base predefinidas.
const PRESETS = [
    { name: 'Retrato', width: 896, height: 1152 },
    { name: 'Fotografía vertical', width: 832, height: 1216 },
    { name: 'Móvil', width: 720, height: 1280 },
    { name: 'TV', width: 1152, height: 896 },
    { name: 'Fotografía horizontal', width: 1216, height: 832 },
    { name: 'Panorámico', width: 1344, height: 768 },
    { name: 'Cine', width: 1536, height: 640 },
]

// Redondea a 2 decimales y quita ceros sobrantes (1164.80 → 1164.8).
const formatSize = (value: number) => String(Math.round(value * 100) / 100)

export const ModalReminder = ({ onClose }: ModalReminderProps) => {
    const [presetIndex, setPresetIndex] = useState(0)
    const { width, height } = PRESETS[presetIndex]
    const [scale, setScale] = useState(SCALES[0])

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [onClose])

    return (
        <div className='fixed inset-0 z-10 flex justify-center items-center bg-black/60' onClick={onClose}>
            <div className='bg-gray-900 p-4 border-gray-300 border-2 rounded max-w-3xl w-full' onClick={(event) => event.stopPropagation()}>
                <div className='flex justify-between items-center pb-2'>
                    <h3 className='text-xl text-white'>Recordatorio</h3>
                    <button type='button' className='px-2 border border-white rounded text-white' onClick={onClose}>×</button>
                </div>
                <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                    <ul className='divide-y divide-gray-700'>
                        {TERMS.map((term) => (
                            <li key={term.en} className='py-1'>
                                <p className='text-white select-all'>{term.en}</p>
                                <p className='text-gray-400 text-sm'>{term.es}</p>
                            </li>
                        ))}
                    </ul>
                    <div className='text-white'>
                        <h4 className='pb-2 text-lg'>Escalar resolución</h4>
                        <div className='flex flex-wrap items-center gap-2'>
                            <select
                                className='px-1 bg-gray-800 border border-gray-500 rounded'
                                value={presetIndex}
                                onChange={(event) => setPresetIndex(Number(event.target.value))}
                            >
                                {PRESETS.map((item, index) => (
                                    <option key={`${item.name}-${item.width}x${item.height}`} value={index}>
                                        {item.name}
                                    </option>
                                ))}
                            </select>
                            <span>{width} × {height}</span>
                            <span>=</span>
                            <select
                                className='px-1 bg-gray-800 border border-gray-500 rounded'
                                value={scale}
                                onChange={(event) => setScale(Number(event.target.value))}
                            >
                                {SCALES.map((option) => (
                                    <option key={option} value={option}>x {option}</option>
                                ))}
                            </select>
                            <span>{formatSize(width * scale)} × {formatSize(height * scale)}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
