export function BrandLogo({ decorative = false }: { decorative?: boolean }) {
  return <span className="brand-logo">
    <img src="/art/kissankonnect-original.png" width={3000} height={3000}
      alt={decorative ? '' : 'KissanKonnect'} />
  </span>
}
