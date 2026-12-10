-- Address search now also uses the Base Adresse Nationale.
-- Only replaces the sentence of the starting text: a policy already edited from the
-- admin is left as it is.
UPDATE "LegalPage"
SET "content" = replace(
      "content",
      'La recherche d''adresse passe par nos serveurs, qui interrogent le service Nominatim d''OpenStreetMap.',
      'La recherche d''adresse passe par nos serveurs, qui interrogent la Base Adresse Nationale (service public de l''IGN) et, pour les lieux, le service Nominatim d''OpenStreetMap : votre adresse IP ne leur est pas transmise.'
    ),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'politique-de-confidentialite'
  AND "content" LIKE '%service Nominatim d''OpenStreetMap.%';
