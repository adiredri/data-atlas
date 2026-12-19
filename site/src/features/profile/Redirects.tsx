import { Navigate } from 'react-router';

/** /me/settings was merged into /me (round 4, W6): the old address lands on the account half of the same page. */
export function ToAccount() {
  return <Navigate to={{ pathname: '/me', hash: '#account' }} replace />;
}

/** /me/appearance too: the appearance choices are a section of /me. */
export function ToAppearance() {
  return <Navigate to={{ pathname: '/me', hash: '#appearance' }} replace />;
}
