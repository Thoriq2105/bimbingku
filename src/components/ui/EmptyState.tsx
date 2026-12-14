import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-full bg-secondary text-primary flex items-center justify-center">
        {icon || <Inbox className="w-6 h-6" />}
      </div>
      <div className="max-w-md">
        <h3 className="font-title text-title-lg text-on-surface">{title}</h3>
        <p className="font-body text-body-md text-on-surface-variant mt-1">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
