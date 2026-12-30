import { useEffect, useState } from "react";
import { Bot } from "lucide-react";

type CharacterAvatarProps = {
  name: string;
  avatarUrl?: string | null;
  className?: string;
};

/**
 * Circular 2D portrait shown beside a character persona's name across cards and chat.
 * Gracefully falls back to initials/icon if no portrait is set or the image fails to load.
 */
export function CharacterAvatar({
  name,
  avatarUrl,
  className = "h-10 w-10",
}: CharacterAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  const trimmed = avatarUrl?.trim();
  const initials = name
    .trim()
    .split(/[\s—-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  if (trimmed && !failed) {
    return (
      <img
        src={trimmed}
        alt={`${name} portrait`}
        onError={() => setFailed(true)}
        className={`${className} rounded-full object-cover border border-primary/40 bg-card shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={`${name} avatar`}
      className={`${className} rounded-full border border-primary/40 bg-primary/15 text-primary flex items-center justify-center font-display font-bold text-xs shrink-0`}
    >
      {initials || <Bot className="h-4 w-4" />}
    </div>
  );
}
