import { Github } from 'lucide-react';

export function GitHubLink({ className, iconOnly = false }: { className: string; iconOnly?: boolean }) {
  return (
    <a
      href="https://github.com/kanishk-am"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="kanishk-am on GitHub"
      title="kanishk-am on GitHub"
      className={className}
    >
      <Github className="h-4 w-4" aria-hidden="true" />
      {!iconOnly && 'kanishk-am on GitHub'}
    </a>
  );
}
