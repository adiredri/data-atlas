import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button, EmptyState } from '@/ui';

/**
 * Catches a render crash inside one page so the shell (sidebar, tab bar, search) stays usable and the person gets a
 * way out instead of a blank screen. The shell keys it by path, so moving to another page resets it.
 */
export class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('page crashed', error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="py-10">
        <EmptyState
          icon={<TriangleAlert />}
          title="הדף הזה לא נטען כמו שצריך"
          hint="אפשר לרענן ולנסות שוב, או לחזור לדף הבית. ההתקדמות שלך שמורה."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => window.location.reload()}>רענון</Button>
              <Button variant="secondary" onClick={() => window.location.assign('/')}>
                לדף הבית
              </Button>
            </div>
          }
        />
      </div>
    );
  }
}
