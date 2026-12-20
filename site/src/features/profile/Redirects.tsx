import { Navigate } from 'react-router';

/** /me/appearance: the appearance choices are a section of /me/settings. */
export function ToAppearance() {
  return <Navigate to={{ pathname: '/me/settings', hash: '#appearance' }} replace />;
}
