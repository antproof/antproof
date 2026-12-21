import { configVariable, defineConfig } from "hardhat/config";
import toolbox from "@nomicfoundation/hardhat-toolbox-viem";
import upgrades from "@openzeppelin/hardhat-upgrades/viem";

export default defineConfig({
  plugins: [toolbox, upgrades],
  solidity: {
    version: "0.8.28",
    npmFilesToBuild: ["@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol"],
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun" },
  },
  networks: {
    robinhoodTestnet: {
      type: "http",
      chainId: 46630,
      url: "https://rpc.testnet.chain.robinhood.com",
      accounts: [configVariable("DEPLOYER_PRIVATE_KEY")],
    },
    localFork: { type: "http", chainId: 46630, url: "http://127.0.0.1:8547", accounts: "remote" },
    robinhoodMainnet: {
      type: "http",
      chainId: 4663,
      url: "https://rpc.mainnet.chain.robinhood.com",
      accounts: [configVariable("DEPLOYER_PRIVATE_KEY")],
    },
  },
  chainDescriptors: {
    46630: {
      name: "Robinhood Chain Testnet",
      blockExplorers: { blockscout: { url: "https://explorer.testnet.chain.robinhood.com", apiUrl: "https://explorer.testnet.chain.robinhood.com/api" } },
    },
    4663: {
      name: "Robinhood Chain",
      blockExplorers: { blockscout: { url: "https://robinhoodchain.blockscout.com", apiUrl: "https://robinhoodchain.blockscout.com/api" } },
    },
  },
});
