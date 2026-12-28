{
  description = "system flake";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs/nixos-26.11";
    home-manager.url = "github:nix-community/home-manager/release-26.11";
    home-manager.inputs.nixpkgs.follows = "nixpkgs";
    # Unpinned URL: `just update` re-locks it to the newest release. JIT build: opensec-pi-fff needs bun:ffi.
    pi-bolt.url = "https://github.com/opensec-git/Pi-Bolt/releases/latest/download/pi-bolt-linux-x64-jit.tar.xz";
    pi-bolt.flake = false;
  };

  outputs =
    { nixpkgs, home-manager, pi-bolt, ... }:
    let
      stateVersion = "26.11";

      mkPkgs =
        system:
        import nixpkgs {
          inherit system;
          config.allowUnfree = true;
          overlays = [
            (final: prev: {
              # Prebuilt Bun binary, copied as is: patchelf/strip break it. NixOS runs it via nix-ld.
              pi-bolt = final.stdenvNoCC.mkDerivation {
                pname = "pi-bolt";
                version = "latest";
                src = pi-bolt;
                dontFixup = true;
                installPhase = ''
                  mkdir -p $out/lib $out/bin
                  cp -r . $out/lib/pi-bolt
                  ln -s $out/lib/pi-bolt/pi $out/bin/pi-bolt
                '';
              };
            })
          ];
        };

      mkHome =
        {
          system,
          username,
          homeDirectory,
        }:
        let
          pkgs = mkPkgs system;
        in
        home-manager.lib.homeManagerConfiguration {
          inherit pkgs;
          modules = [
            (import ./modules/home.nix {
              inherit
                pkgs
                stateVersion
                username
                homeDirectory
                ;
              packages = import ./modules/packages.nix { inherit pkgs; };
            })
          ];
        };
    in
    {
      nixosConfigurations.nixos = nixpkgs.lib.nixosSystem {
        system = "x86_64-linux";
        modules = [
          ./modules/hardware-configuration.nix
          ./modules/configuration.nix
          {
            _module.args = {
              inherit stateVersion;
              packages = import ./modules/packages.nix {
                pkgs = mkPkgs "x86_64-linux";
              };
            };
          }
        ];
      };

      homeConfigurations = {
        "cvhew" = mkHome {
          system = "x86_64-linux";
          username = "cvhew";
          homeDirectory = "/home/cvhew";
        };
      };
    };
}
