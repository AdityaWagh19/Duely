import { useState } from 'react';
import { serviceMonogram } from '../utils/discovery';
import { LOGO_KEYS, resolveLogoKey } from '../utils/serviceLogos';

/**
 * Displays a real brand logo from /logos when one is available, falling back
 * to a two-letter monogram tile for services without a bundled mark.
 * The mark is decorative (aria-hidden) because every usage shows the service
 * name as nearby text, so screen readers are not given duplicate labels.
 */
export default function ServiceLogo({
  logoKey,
  serviceKey,
  name = '',
  vendor = '',
  size = 40,
  round = false,
  plain = false,
  className = '',
  tileColor = null,
}) {
  const [failed, setFailed] = useState(false);
  const key = resolveLogoKey({ serviceKey: logoKey || serviceKey, name, vendor });
  const available = Boolean(key && LOGO_KEYS.has(key)) && !failed;
  const classes = [
    'service-logo',
    round ? 'service-logo--round' : '',
    plain ? 'service-logo--plain' : '',
    available ? '' : 'service-logo--fallback',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const style = {
    '--logo-size': `${size}px`,
    ...(tileColor ? { '--tile-color': tileColor } : null),
  };

  if (available) {
    return (
      <span className={classes} style={style} aria-hidden="true">
        <img src={`/logos/${key}.svg`} alt="" width={size} height={size} onError={() => setFailed(true)} />
      </span>
    );
  }

  return (
    <span className={classes} style={style} aria-hidden="true">
      {serviceMonogram(name || key || '?')}
    </span>
  );
}
