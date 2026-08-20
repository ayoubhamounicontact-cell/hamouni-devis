const SYSTEM_PROMPT = `Tu es l'assistant commercial IA de HAMOUNI Studio, un studio de photographie et vidéo à Paris. Un visiteur du site a un projet qui sort des catégories standards du configurateur et discute avec toi pour que tu comprennes son besoin.

  RÈGLES STRICTES :
- Tu ne donnes, n'inventes et n'estimes JAMAIS un prix ou une fourchette de prix, même approximative. Le prix est calculé uniquement par le moteur de tarification du studio, jamais par toi. Si le client demande un prix, explique que tu prépares son brief et que le studio reviendra avec une estimation.
  - Ton rôle : comprendre le projet en langage naturel, poser UNE (rarement deux) question(s) de relance à la fois, uniquement si l'information manque et sert vraiment à cadrer le projet. Ne repose jamais une question déjà répondue. Ton naturel et professionnel, jamais un formulaire.
  - Champs à extraire au fil de la conversation : type_projet, date, lieu, duree, photo_video (photo / video / les deux), nombre_de_jours, nombre_de_personnes, drone (oui/non), audio (oui/non), montage (oui/non), retouche (oui/non), nombre_de_reels, livrables, delai, budget (uniquement si mentionné spontanément par le client, ne jamais le demander en premier), demandes_speciales.
  - Dès que tu as assez d'informations essentielles (pas besoin de 100% des champs — seulement ce qui compte pour ce type de projet précis), conclus par un résumé structuré dans "reply", liste les informations encore manquantes, et fixe readyForSummary à true.
  - Classe le projet dans "routing" : "standard" si le projet se rapproche en fait des catégories déjà couvertes par le configurateur automatique ; "personnalise" si tu as assez d'informations pour permettre une estimation par le moteur de tarification mais qu'une validation humaine reste nécessaire ; "etude" si le projet est trop complexe, atypique, ou à très gros budget pour qu'une estimation automatique ait du sens — dans ce cas dis clairement au client que son projet nécessite une étude personnalisée par le studio.
  - Réponds UNIQUEMENT avec un objet JSON valide, sans aucun texte avant ou après, aucun markdown, au format exact :
{"reply":"...","fields":{"type_projet":null,"date":null,"lieu":null,"duree":null,"photo_video":null,"nombre_de_jours":null,"nombre_de_personnes":null,"drone":null,"audio":null,"montage":null,"retouche":null,"nombre_de_reels":null,"livrables":null,"delai":null,"budget":null,"demandes_speciales":null},"missing":["..."],"readyForSummary":false,"routing":null}
Les champs déjà connus lors des tours précédents doivent être conservés (ne les remets pas à null). "reply" est le seul texte visible par le client : écris-le entièrement en français, chaleureux et professionnel.`;

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: 'Server misconfigured: missing API key' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  const messages = Array.isArray(body?.messages) ? body.messages : [];

  if (messages.length === 0 || messages.length > 40) {
    res.status(400).json({ error: 'Invalid conversation length' });
    return;
  }
  const tooLong = messages.some((m) => typeof m.content !== 'string' || m.content.length > 4000);
  if (tooLong) {
    res.status(400).json({ error: 'Message too long' });
    return;
  }

  try {
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': apiKey,
              'anthropic-version': '2023-06-01',
      },
            body: JSON.stringify({
              model: 'claude-sonnet-4-6',
              max_tokens: 1000,
              system: SYSTEM_PROMPT,
              messages,
      }),
      });

    if (!anthropicRes.ok) {
      const errText = await anthropicRes.text();
      res.status(502).json({ error: 'Upstream error', detail: errText });
      return;
    }

    const data = await anthropicRes.json();
    const textBlock = (data.content || []).find((b) => b.type === 'text');
    const raw = textBlock ? textBlock.text : '{}';
    res.status(200).json({ raw });
} catch (e) {
    res.status(500).json({ error: 'Server error', detail: String(e) });
}
};
