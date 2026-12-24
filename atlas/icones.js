// Ícones do Atlas em SVG próprio: funcionam no Foundry e no site, sem depender de biblioteca de ícones.
const traco = corpo => `<svg class="icone" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;

export const icones = {
  inicio: traco('<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>'),
  mundo: traco('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.6 2.4 3.8 5.2 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.2-3.8-8.5S9.4 5.9 12 3.5z"/>'),
  corda: traco('<path d="M4 18 18 4"/><path d="M7 15l2 2M10 12l2 2M13 9l2 2"/><circle cx="4" cy="18" r="1.6"/><circle cx="18" cy="4" r="1.6"/>'),
  lentes: traco('<path d="M12 4 3 9l9 5 9-5-9-5z"/><path d="M3 14l9 5 9-5"/>'),
  ferramentas: traco('<rect x="3.5" y="8.5" width="17" height="11" rx="1.5"/><path d="M9 8.5V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2.5"/><path d="M3.5 13h17"/><path d="M11 13v2h2v-2"/>'),
  tela: traco('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  diario: traco('<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z"/><path d="M5 17a3 3 0 0 1 3-3h10"/><path d="M9 8h5"/>'),
  missoes: traco('<path d="M6 21V4"/><path d="M6 5c4-2.5 7 2.5 12 0v8c-5 2.5-8-2.5-12 0"/>'),
  olho: traco('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  importar: traco('<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19h14"/>'),
  procurar: traco('<circle cx="11" cy="11" r="6"/><path d="m20 20-4.3-4.3"/>'),
  legenda: traco('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M13 7h7M13 17h7"/>')
};
