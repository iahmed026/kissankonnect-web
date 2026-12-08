export function BrandLogo({ decorative = false }: { decorative?: boolean }) {
  return <img className="brand-logo" src="/art/kissankonnect-logo.webp"
    width={810} height={156} alt={decorative ? '' : 'KissanKonnect'} />
}
