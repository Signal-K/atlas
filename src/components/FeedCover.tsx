import type { FeedImage } from '../lib/feedImages'

// Newsletter cover photo with a same-origin fallback if the first URL fails
// (for example an offline remote catalogue image).
export function FeedCover({ image, className = 'news-cover', alt = '', eager = false }: {
  image: FeedImage
  className?: string
  alt?: string
  eager?: boolean
}) {
  return <img
    key={image.url}
    className={className}
    src={image.url}
    alt={alt}
    loading={eager ? 'eager' : 'lazy'}
    decoding="async"
    onError={event => {
      const img = event.currentTarget
      if (img.dataset.fallback !== '1') {
        img.dataset.fallback = '1'
        img.src = image.fallback
      } else {
        img.hidden = true
      }
    }}
  />
}
