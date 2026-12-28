# Menu Outils (site nav)

The « Outils » menu of the public nav, desktop and mobile. Built in `src/features/landing/components/site-nav.tsx` (`ToolsPanel`).

## Paper

| Screen | Artboard |
|---|---|
| Desktop, chosen | `Menu Outils · B3 Retenu · Liste + ligne d’aperçu · Desktop`: the tools in two columns (icon and name), one line under them describing the tool under the pointer or focus, « Voir tous les outils » on the right |
| Mobile | `Menu Outils · B3 Retenu · Menu ≡ · Outils ouvert · Mobile`: the tools open inside the ≡ sheet |
| Explored, not built | Variants A, B, C, B1, B2 |
| Design system | `Design system · Composants`, row « Menu Outils B3 »: the panel and its motion notes |

## Layout rules

- **Fixed width.** The panel is 640px wide (`w-160`) whatever the description line says. It never resizes while the pointer moves.
- **Kept in the window.** Centred under « Outils ». When that would run off a narrow window (768–900px), it shifts sideways to keep 16px from both edges (`PANEL_MARGIN`). Measured on opening and on resize.
- **From 1024px.** The desktop nav (links, language, Connexion, Commencer) shows from 1024px (`lg`). Below that, the ≡ sheet: at 768–1023px the desktop bar didn't fit (logo squeezed, « Commencer » cut).
- **Coming soon.** A tool that isn't live shows « Bientôt », greyed and not a link. The Recherche CNP is live.
- **Paid AI tool.** A tool that costs Crédits Stanzy (the Lettre explicative) shows « IA » in rouge and is left out of the « N outils gratuits » count. It is the 7th entry, at the foot of the first column; it opens in Mon espace, after sign-in.

## Motion

| Interaction | Motion | Reduced motion |
|---|---|---|
| Panel opens / closes | Fade, 4px drop and `blur-sm` → none, 200ms ease-out | same, no blur |
| Highlight between tools | One highlight glides to the tool under the pointer or focus: `transform`, size and tint, 200ms `--ease-out-expo` (`cubic-bezier(0.19, 1, 0.22, 1)`). Written to the DOM, not to state, so a move costs no render. The first placement after opening jumps; only moves between tools glide | fades, no glide |
| Tool text | Colour, 150ms | same |
| Description line | The new line enters from 4px below with a fade, 150ms ease-out (`@starting-style`) | fade only |
| « Voir tous les outils » | Arrow nudges 2px right on hover | same |

The panel opens on hover and on click, never from a keyboard shortcut. It has no other motion: no stagger, no scale.
