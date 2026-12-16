on run argv
 set wantedTitle to item 1 of argv
 set wantedArtist to item 2 of argv
 tell application "Music"
  set foundTracks to (every track of library playlist 1 whose name is wantedTitle and artist is wantedArtist)
  if (count of foundTracks) > 0 then
   play item 1 of foundTracks
   return "played"
  end if
 end tell
 return "not-found"
end run
