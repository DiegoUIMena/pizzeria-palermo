import Image from "next/image"

export default function FooterDivider() {
  return (
    <div
      className="w-full"
      style={{
        backgroundImage: 'url(/banners/footer.webp)',
        backgroundRepeat: 'repeat-x',
        backgroundSize: 'auto 100%',
        backgroundPosition: 'center',
        height: 'auto',
        minHeight: '100px'
      }}
    >
      <Image
        src="/banners/footer.webp"
        alt="Guarda Pizzería Palermo"
        width={1200}
        height={300}
        className="invisible w-auto h-auto"
        quality={90}
      />
    </div>
  )
}
