import {BRAND_NAME,BRAND_TAGLINE} from '@/lib/brand';

type BrandVariant='original'|'black'|'white';

export function BrandMark({variant='original'}:{variant?:BrandVariant}){
  return <span className={`brand-mark brand-mark-${variant}`} aria-hidden="true"><img src={`/brand/loopi-${variant}.svg?v=20261123`} alt="" width={42} height={42}/></span>;
}

export function BrandWordmark({variant='original'}:{variant?:BrandVariant}){
  return <><BrandMark variant={variant}/><span className="brand-copy"><span className="brand-name">{BRAND_NAME}</span><span className="brand-tagline">{BRAND_TAGLINE}</span></span></>;
}
