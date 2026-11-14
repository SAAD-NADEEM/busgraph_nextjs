"use client";
import { useState, useEffect, useRef } from "react";
import { getAutocomplete, AutocompleteResult } from "@/utils/autocomplete";

interface Props {
  placeholder: string;
  onSelect: (label: string, coords: [number, number]) => void;
  onClear?: () => void;
  dark?: boolean;
  initialValue?: string;
}

export default function SearchInput({
  placeholder,
  onSelect,
  onClear,
  dark = true,
  initialValue = "",
}: Props) {
  const [query, setQuery] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<AutocompleteResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectionRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (initialValue !== undefined && initialValue !== query) {
      setQuery(initialValue);
    }
  }, [initialValue]);

  useEffect(() => {
    if (selectionRef.current) {
      selectionRef.current = false;
      return;
    }

    if (query.length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    setLoading(true);
    const currentQuery = query;
    debounceRef.current = setTimeout(async () => {
      const results = await getAutocomplete(currentQuery);
      if (currentQuery === query) {
        setSuggestions(results);
        setOpen(true);
        setLoading(false);
      }
    }, 350);
  }, [query]);

  const handleSelect = (item: AutocompleteResult) => {
    selectionRef.current = true;
    setQuery(item.label);
    setOpen(false);
    onSelect(item.label, item.coords);
  };

  const handleClear = () => {
    setQuery("");
    setSuggestions([]);
    setOpen(false);
    onClear?.();
  };

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%" }}>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => query.length >= 2 && suggestions.length > 0 && setOpen(true)}
        placeholder={placeholder}
        style={{
          width: "100%",
          padding: "10px 32px 10px 10px",
          borderRadius: "8px",
          border: "1px solid var(--border)",
          background: "var(--secondary)",
          color: "var(--foreground)",
          boxSizing: "border-box",
          fontSize: "14px",
          outline: "none",
        }}
      />

      {loading && (
        <div
          style={{
            position: "absolute",
            right: "10px",
            top: "50%",
            transform: "translateY(-50%)",
            fontSize: "11px",
            color: "var(--muted-foreground)",
          }}
        >
          Searching...
        </div>
      )}

      {!loading && query.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          style={{
            position: "absolute",
            right: "8px",
            top: "50%",
            transform: "translateY(-50%)",
            background: "none",
            border: "none",
            color: "var(--muted-foreground)",
            cursor: "pointer",
            fontSize: "14px",
            padding: "2px 6px",
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          title="Clear"
        >
          ✕
        </button>
      )}

      {open && (
        <ul
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            background: "var(--popover)",
            border: "1px solid var(--border)",
            borderRadius: "8px",
            marginTop: "4px",
            listStyle: "none",
            padding: 0,
            zIndex: 9999,
            boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
            maxHeight: "220px",
            overflowY: "auto",
            scrollbarWidth: "thin",
          }}
        >
          {suggestions.length > 0
            ? suggestions.map((item, i) => (
                <li
                  key={i}
                  onClick={() => handleSelect(item)}
                  style={{
                    padding: "9px 12px",
                    cursor: "pointer",
                    borderBottom: "1px solid var(--border)",
                    textAlign: "left",
                    background: "var(--popover)",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.background = "var(--secondary)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.background = "var(--popover)")
                  }
                >
                  <div
                    style={{
                      fontSize: "13px",
                      color: "var(--popover-foreground)",
                      lineHeight: "1.4",
                    }}
                  >
                    {item.label}
                  </div>
                </li>
              ))
            : !loading && (
                <li
                  style={{
                    padding: "10px 12px",
                    fontSize: "13px",
                    color: "var(--muted-foreground)",
                  }}
                >
                  No results found for Karachi
                </li>
              )}
        </ul>
      )}
    </div>
  );
}
