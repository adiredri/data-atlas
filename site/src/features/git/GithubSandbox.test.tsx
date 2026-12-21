import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GithubSandbox } from './GithubSandbox';

function type(line: string) {
  fireEvent.change(screen.getByPlaceholderText('git status'), { target: { value: line } });
  fireEvent.click(screen.getByRole('button', { name: 'הרץ פקודה' }));
}

describe('GithubSandbox', () => {
  it('shows the open pull request of the scenario and merges it', () => {
    render(<GithubSandbox widgetId="github-pr" playHtml="" />);
    expect(screen.getAllByText(/Add FX rates table/).length).toBeGreaterThan(0);
    type('gh pr review 1 --approve');
    type('gh pr merge 1 --squash');
    expect(screen.getAllByText(/מוזג/).length).toBeGreaterThan(0);
  });

  it('draws the workflow panel for github-actions', () => {
    render(<GithubSandbox widgetId="github-actions" playHtml="" />);
    expect(screen.getByText('קבצי workflow בתיקייה')).toBeInTheDocument();
  });

  it('draws the protection panel for github-protect', () => {
    render(<GithubSandbox widgetId="github-protect" playHtml="" />);
    expect(screen.getByText('כללי הגנה על ענפים')).toBeInTheDocument();
  });

  it('renders nothing for an unknown widget id', () => {
    const { container } = render(<GithubSandbox widgetId="github-nope" playHtml="" />);
    expect(container).toBeEmptyDOMElement();
  });
});
