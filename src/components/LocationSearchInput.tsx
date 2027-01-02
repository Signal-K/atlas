import { useEffect, useId, useRef, useState } from 'react'
import { cityLabel, type City } from '../lib/cities'
import { curatedLocationMatches, searchLocations } from '../lib/locationSearch'

interface LocationSearchInputProps {
  id: string
  value: string
  onChange: (value: string) => void
  onSelect: (city: City) => void
  placeholder?: string
  dismissOnSelect?: boolean
}

export function LocationSearchInput({ id, value, onChange, onSelect, placeholder = 'Town or city', dismissOnSelect = false }: LocationSearchInputProps) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [results, setResults] = useState<City[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const query = value.trim()
    if (!open || query.length < 2) {
      setResults([])
      setLoading(false)
      return
    }

    const controller = new AbortController()
    let active = true
    const fallback = curatedLocationMatches(query)
    setResults(fallback)
    setLoading(true)
    const timer = window.setTimeout(() => {
      searchLocations(query, controller.signal)
        .then((matches) => { if (active) setResults(matches.length > 0 ? matches : fallback) })
        .catch((error: unknown) => {
          if (active && !(error instanceof DOMException && error.name === 'AbortError')) setResults(fallback)
        })
        .finally(() => { if (active) setLoading(false) })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [value, open])

  function choose(city: City) {
    // A landing picker should dismiss its keyboard and leave the viewport
    // with the newly selected city. Do not refocus or scroll the field.
    if (dismissOnSelect) inputRef.current?.blur()
    setOpen(false)
    onSelect(city)
  }

  return (
    <div className="location-search">
      <input
        ref={inputRef}
        id={id}
        type="search"
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setOpen(true)
        }}
        onFocus={(event) => {
          // Once a city is chosen, `value` holds its full formatted label
          // ("London, England, United Kingdom"), which re-triggers search
          // as a near-useless query and gave no way back to a fresh pick
          // list -- select it so focusing/re-opening the field is an
          // implicit "search again" instead of a dead end.
          event.target.select()
          setOpen(true)
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
      />
      {value && (
        <button
          type="button"
          className="location-search-clear"
          aria-label="Clear and search again"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onChange('')
            setOpen(true)
          }}
        >
          ×
        </button>
      )}
      {open && value.trim().length >= 2 && (
        <div className="location-search-popover" id={listId} role="listbox">
          {results.map((city) => (
            <button
              type="button"
              role="option"
              aria-label={cityLabel(city)}
              key={`${city.lat}:${city.lon}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => { if (dismissOnSelect) event.preventDefault(); choose(city) }}
            >
              <strong>{city.name}</strong>{' '}
              <span>{[city.admin1, city.country].filter(Boolean).join(', ') || `${city.lat.toFixed(2)}, ${city.lon.toFixed(2)}`}</span>
            </button>
          ))}
          {loading && <span className="location-search-status">Searching places…</span>}
          {!loading && results.length === 0 && <span className="location-search-status">No matching place found.</span>}
        </div>
      )}
    </div>
  )
}
