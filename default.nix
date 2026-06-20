{ pkgs ? import
    (fetchTarball {
      name = "jpetrucciani-2026-06-19";
      url = "https://github.com/jpetrucciani/nix/archive/0dc5ca6cc46a2214395a3e0b6e39096a7a3ca91c.tar.gz";
      sha256 = "0zpcmrsvqxpwv01w3r906kdv5xiv723hz25chnic2wvq7gr8kbac";
    })
    { }
}:
let
  name = "calcite";

  tools = with pkgs; {
    cli = [
      jfmt
      nixup
    ];
    bun = [ bun ];
    scripts = pkgs.lib.attrsets.attrValues scripts;
  };

  scripts = with pkgs; {
    package_chrome_webstore = pog {
      name = "package_chrome_webstore";
      description = "validate and zip the extension for Chrome Web Store upload";
      flags = [
        {
          name = "source";
          description = "extension source directory";
          default = "src";
        }
        {
          name = "outdir";
          description = "directory to write the package zip";
          default = "dist";
        }
      ];
      strict = true;
      script = ''
        repo_root="$(${coreutils}/bin/pwd -P)"

        case "$source" in
          /*) source_dir="$source" ;;
          *) source_dir="$repo_root/$source" ;;
        esac
        case "$outdir" in
          /*) out_dir="$outdir" ;;
          *) out_dir="$repo_root/$outdir" ;;
        esac

        if [ ! -d "$source_dir" ]; then
          printf 'source directory not found: %s\n' "$source_dir" >&2
          exit 1
        fi

        source_dir="$(${coreutils}/bin/realpath "$source_dir")"
        ${coreutils}/bin/mkdir -p "$out_dir"
        out_dir="$(${coreutils}/bin/realpath "$out_dir")"

        case "$out_dir/" in
          "$source_dir"/* | "$source_dir/")
            printf 'outdir must not be inside the extension source: %s\n' "$out_dir" >&2
            exit 1
            ;;
        esac

        manifest="$source_dir/manifest.json"
        if [ ! -f "$manifest" ]; then
          printf 'manifest.json must be at the extension root: %s\n' "$manifest" >&2
          exit 1
        fi

        ${jq}/bin/jq empty "$manifest"
        ${jq}/bin/jq -e '.manifest_version == 3' "$manifest" >/dev/null

        extension_name="$(${jq}/bin/jq -er '.name | select(type == "string" and length > 0)' "$manifest")"
        version="$(${jq}/bin/jq -er '.version | select(type == "string" and length > 0)' "$manifest")"
        safe_name="$(${jq}/bin/jq -rn --arg name "$extension_name" '$name | ascii_downcase | gsub("[^a-z0-9._-]+"; "-") | gsub("^-+|-+$"; "")')"
        if [ -z "$safe_name" ]; then
          safe_name="extension"
        fi

        tmp="$(${coreutils}/bin/mktemp -d)"
        cleanup() {
          ${coreutils}/bin/rm -rf "$tmp"
        }
        trap cleanup EXIT

        refs="$tmp/manifest-refs"
        ${jq}/bin/jq -r '
          [
            .action.default_popup? // empty,
            .background.service_worker? // empty,
            ((.icons? // {}) | to_entries[]?.value),
            (
              if (.action.default_icon? | type) == "string" then
                .action.default_icon
              elif (.action.default_icon? | type) == "object" then
                .action.default_icon | to_entries[]?.value
              else
                empty
              end
            )
          ] | .[]
        ' "$manifest" > "$refs"
        while IFS= read -r required_file; do
          if [ -n "$required_file" ] && [ ! -f "$source_dir/$required_file" ]; then
            printf 'manifest references missing file: %s\n' "$required_file" >&2
            exit 1
          fi
        done < "$refs"

        secret="$(${findutils}/bin/find "$source_dir" -type f \( -name '*.pem' -o -name '*.key' -o -name '*.p12' \) -print -quit)"
        if [ -n "$secret" ]; then
          printf 'refusing to package private key material: %s\n' "$secret" >&2
          exit 1
        fi

        out="$out_dir/$safe_name-chrome-webstore-v$version.zip"
        ${coreutils}/bin/rm -f "$out"

        (
          cd "$source_dir"
          ${findutils}/bin/find . -type f -printf '%P\n' | ${coreutils}/bin/sort > "$tmp/files"
          ${zip}/bin/zip -q -X "$out" -@ < "$tmp/files"
        )

        printf 'wrote %s\n' "$out"
      '';
    };
  };
  paths = pkgs.lib.flatten [ (builtins.attrValues tools) ];
  env = pkgs.buildEnv {
    inherit name paths; buildInputs = paths;
  };
in
(env.overrideAttrs (_: {
  inherit name;
  NIXUP = "0.0.10";
})) // { inherit scripts; }
