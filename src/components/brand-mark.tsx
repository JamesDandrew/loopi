import {BRAND_NAME,BRAND_TAGLINE} from '@/lib/brand';

export function BrandMark(){
  return <span className="brand-mark" aria-hidden="true"><img src="/icon.svg?v=20261027-loopi" alt="" width={42} height={42}/></span>;
}

export function BrandWordmark(){
  return <><BrandMark/><span className="brand-copy"><span className="brand-name">{BRAND_NAME}</span><span className="brand-tagline">{BRAND_TAGLINE}</span></span></>;
}
