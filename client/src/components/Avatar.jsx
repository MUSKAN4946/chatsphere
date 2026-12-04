export default function Avatar({
  name,
  src,
  size = "w-12 h-12",
  glass = false,
}) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className={`${size} shrink-0 rounded-full object-cover`}
      />
    );
  }

  const bg = glass ? "bg-white/25" : "bg-gradient-to-br from-primary to-accent";

  return (
    <div
      className={`${size} shrink-0 rounded-full ${bg} text-white font-semibold flex items-center justify-center uppercase`}
    >
      {name?.[0]}
    </div>
  );
}