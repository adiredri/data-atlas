import { WelcomeView } from './WelcomePage';

export { RecoveryCodeScreen } from './RecoveryCodeScreen';

/** /signup is the launch page with the signup tab open. */
export default function SignupPage() {
  return <WelcomeView initialTab="signup" />;
}
