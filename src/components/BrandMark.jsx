import logo from '../assets/logo-mark.png'

/**
 * Isotipo de Connect AI Agents.
 * `adaptive`: en modo oscuro se asienta sobre una base blanca redondeada, porque
 * el azul marino de la mitad derecha se pierde sobre fondos oscuros.
 */
export default function BrandMark({ size = 28, adaptive = false, className = '', style }) {
  return (
    <span
      className={`brand-mark ${adaptive ? 'brand-mark--adaptive' : ''} ${className}`}
      style={{ width: size, height: size, ...style }}
    >
      <img src={logo} alt="Connect AI Agents" width={size} height={size} draggable={false} />
    </span>
  )
}
