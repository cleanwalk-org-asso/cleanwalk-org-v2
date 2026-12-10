-- CreateTable
CREATE TABLE "LegalPage" (
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" INTEGER,

    CONSTRAINT "LegalPage_pkey" PRIMARY KEY ("slug")
);

-- AddForeignKey
ALTER TABLE "LegalPage" ADD CONSTRAINT "LegalPage_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Starting content: the text of the former static pages of the front, and a first
-- privacy policy to review.
INSERT INTO "LegalPage" ("slug", "title", "content", "updatedAt") VALUES
('mentions-legales', 'Mentions légales', $md$## Éditeur du site

Le site Cleanwalk.org est édité par l'association Cleanwalk.org (loi 1901).

Contact : [contact@cleanwalk.org](mailto:contact@cleanwalk.org)

## Hébergement

Les informations relatives à l'hébergement du site sont disponibles sur demande à l'adresse de contact ci-dessus.

## Propriété intellectuelle

L'ensemble des contenus présents sur ce site (textes, images, logos, éléments graphiques) est protégé par le droit de la propriété intellectuelle. Toute reproduction, représentation ou diffusion, totale ou partielle, sans autorisation préalable, est interdite.

## Responsabilité

Malgré le soin apporté à la publication des informations, Cleanwalk.org ne peut garantir l'exactitude, l'exhaustivité ou l'actualité permanente des contenus publiés.
$md$, CURRENT_TIMESTAMP),
('conditions-generales-utilisation', 'Conditions générales d''utilisation', $md$## Objet

Les présentes conditions générales d'utilisation (CGU) encadrent l'accès et l'utilisation de la plateforme Cleanwalk.org.

## Accès au service

Le service est accessible gratuitement à tout utilisateur disposant d'un accès à Internet. Certaines fonctionnalités peuvent nécessiter la création d'un compte.

## Compte utilisateur

L'utilisateur s'engage à fournir des informations exactes lors de son inscription et à préserver la confidentialité de ses identifiants.

## Comportements interdits

L'utilisateur s'interdit de publier des contenus illicites, diffamatoires, injurieux, frauduleux ou portant atteinte aux droits de tiers.

## Modification des CGU

Cleanwalk.org se réserve le droit de modifier les présentes CGU à tout moment. La version en vigueur est celle publiée sur cette page.
$md$, CURRENT_TIMESTAMP),
('politique-de-confidentialite', 'Politique de confidentialité', $md$## Responsable du traitement

Les données personnelles collectées sur Cleanwalk.org sont traitées par l'association Cleanwalk.org (loi 1901). Contact : [contact@cleanwalk.org](mailto:contact@cleanwalk.org)

## Données collectées

- **Compte** : nom, adresse email, mot de passe (enregistré uniquement sous forme chiffrée), photo de profil si vous en ajoutez une.
- **Associations** : description, site web, réseaux sociaux et bannière de la page de l'association.
- **Participation** : les ramassages que vous organisez ou rejoignez, et le nombre de personnes qui vous accompagnent.
- **Chat** : les messages envoyés dans le chat d'un ramassage.

Il n'est pas nécessaire de créer un compte pour consulter les ramassages.

## Finalités

Ces données servent uniquement à faire fonctionner le service : gérer votre compte, organiser et rejoindre des ramassages, échanger avec les autres participants et vous envoyer les emails liés à votre compte (réinitialisation du mot de passe, suppression du compte). Elles ne sont ni vendues ni utilisées à des fins publicitaires.

## Connexion avec Google

Si vous choisissez de vous connecter avec Google, Google nous transmet votre nom et votre adresse email.

## Cookies

Le site n'utilise que des cookies nécessaires à son fonctionnement : ceux qui maintiennent votre session lorsque vous êtes connecté. Il n'utilise aucun cookie publicitaire ni outil de mesure d'audience.

## Services tiers

La carte affiche des fonds de carte fournis par OpenFreeMap, à partir des données d'OpenStreetMap : votre navigateur les télécharge directement auprès de ce service. La recherche d'adresse passe par nos serveurs, qui interrogent le service Nominatim d'OpenStreetMap.

## Durée de conservation

Les données de votre compte sont conservées tant que votre compte existe. Lorsque vous supprimez votre compte, votre nom, votre email, votre mot de passe et votre photo sont effacés.

## Vos droits

Vous pouvez à tout moment accéder à vos données, les rectifier ou les supprimer depuis votre compte, ou en écrivant à [contact@cleanwalk.org](mailto:contact@cleanwalk.org). Vous pouvez aussi vous opposer à leur traitement ou demander leur portabilité. Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la CNIL ([cnil.fr](https://www.cnil.fr)).
$md$, CURRENT_TIMESTAMP);
