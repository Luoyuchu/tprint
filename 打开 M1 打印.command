#!/bin/zsh
/usr/bin/open -b com.google.Chrome || exit
exec /usr/bin/open -b com.google.Chrome "${0:A:h}/index.html"
