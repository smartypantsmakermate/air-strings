#!/bin/sh
# Run before every release: gives the page and its scripts one new shared build number.
set -e; o=$(sed -n 's/.*name="build" content="\([0-9]*\)".*/\1/p' index.html); n=$((o + 1))
sed -i "s/content=\"$o\"/content=\"$n\"/; s/?v=$o\"/?v=$n\"/g" index.html
sed -i "s/BUILD = '$o'/BUILD = '$n'/" ui.js; sed -i "s/?v=$o'/?v=$n'/" studio.js; sed -i "s/air-strings-$o/air-strings-$n/" sw.js
echo "build $n"
