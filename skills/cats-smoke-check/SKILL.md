---
name: cats-smoke-check
description: Verify Cats of the World after changes to maps, uploads, magic links, or sighting removal.
---

# Verify Cats of the World

- In sample mode, click a single marker and the numbered Istanbul marker. Check that the gallery shows the right photographs and stories. Repeat at phone width. Use the list below the map to verify keyboard access.
- In a configured test deployment, use three sessions: signed out, invited contributor, and site owner. Start with the deployment instructions in the project README and use test photos. Open a magic link on a phone. Confirm an uninvited address cannot create an account.
- Upload a photo with GPS and another without it. Adjust the suggested pin and place the manual one. Use a phone-size file larger than 4.5 MB. Verify that the public JPEG has no embedded GPS data and can be accessed from its pin after reloading signed out.
- Verify the contributor sees their own records in My Sightings and cannot publish from another contributor’s private staging path or delete their sighting. Verify the owner can remove a test record from Moderation and it disappears from the map, gallery, and public photo storage.
- Use test or explicitly approved sightings for deletion. Record which live checks were blocked by missing environment configuration.
