export default function NoiseOverlay() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      {/* Subtle architectural stage grid */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,244,228,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,244,228,0.28) 1px, transparent 1px)',
          backgroundSize: '104px 104px',
        }}
      />
      {/* Organic liquid ambient aura */}
      <div className="animate-liquid absolute -top-[18%] -left-[12%] h-[48vw] w-[48vw] bg-[#7938FF]/14 blur-[135px]" />
      <div
        className="animate-liquid absolute top-[30%] -right-[14%] h-[44vw] w-[44vw] bg-[#FF287B]/11 blur-[140px]"
        style={{ animationDelay: '-6s' }}
      />
      <div
        className="animate-liquid absolute -bottom-[20%] left-[24%] h-[38vw] w-[38vw] bg-[#FF641E]/10 blur-[130px]"
        style={{ animationDelay: '-11s' }}
      />
      {/* Paper & film grain texture */}
      <div className="noise-grain absolute inset-0" />
    </div>
  );
}
