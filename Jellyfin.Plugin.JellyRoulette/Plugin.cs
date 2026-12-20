using System.Globalization;
using Jellyfin.Plugin.JellyRoulette.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyfin.Plugin.JellyRoulette;

/// <summary>
/// Main plugin class. Jellyfin discovers it automatically on startup by scanning
/// <c>plugins/</c> for any public class inheriting from <see cref="BasePlugin{TConfigurationType}"/>.
/// </summary>
/// <remarks>
/// Implements two interfaces:
/// <list type="bullet">
///   <item><description><see cref="BasePlugin{T}"/> → provides name, GUID, version, and XML-persisted configuration.</description></item>
///   <item><description><see cref="IHasWebPages"/> → registers embedded HTML pages for Jellyfin 10.10+.</description></item>
/// </list>
/// </remarks>
public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    /// <summary>
    /// Embedded resource name for the admin dashboard settings page.
    /// Logical path = RootNamespace + folder + file.
    /// </summary>
    internal const string ConfigPageResource = "Jellyfin.Plugin.JellyRoulette.Configuration.configPage.html";

    /// <summary>
    /// Initializes a new instance of the <see cref="Plugin"/> class.
    /// </summary>
    /// <param name="applicationPaths">Server data/config paths (injected by Jellyfin DI).</param>
    /// <param name="xmlSerializer">Serializer used by Jellyfin to store configuration in <c>configurations/*.xml</c>.</param>
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        Instance = this;
    }

    /// <summary>
    /// Gets the singleton instance, used from middleware and controllers where
    /// constructor injection is not convenient.
    /// </summary>
    public static Plugin? Instance { get; private set; }

    /// <inheritdoc />
    public override string Name => "JellyRoulette";

    /// <inheritdoc />
    public override Guid Id => Guid.Parse("f299f82b-8485-4547-be7c-14e0e10e3b2c");

    /// <inheritdoc />
    public override string Description =>
        "Random movie and series roulette integrated into the Jellyfin web interface.";

    /// <summary>
    /// Gets the assembly version string, exposed on the settings page for diagnostics.
    /// </summary>
    public static string VersionString =>
        typeof(Plugin).Assembly.GetName().Version?.ToString(3) ?? "1.0.0";

    /// <inheritdoc />
    /// <remarks>
    /// Each <see cref="PluginPageInfo"/> becomes:
    /// <list type="bullet">
    ///   <item><description>An entry in <c>GET /web/ConfigurationPages</c> (consumed by the web client).</description></item>
    ///   <item><description>A page served at <c>GET /web/ConfigurationPage?name=Name</c>.</description></item>
    ///   <item><description>If <c>EnableInMainMenu = true</c>, a link with <c>MenuIcon</c> in the admin dashboard "Plugins" drawer.</description></item>
    /// </list>
    /// </remarks>
    public IEnumerable<PluginPageInfo> GetPages()
    {
        return
        [
            // Settings page (Dashboard -> Plugins -> JellyRoulette -> Settings).
            // Admin-only: Jellyfin protects the configuration page list with "RequiresElevation".
            new PluginPageInfo
            {
                Name = Name,
                DisplayName = "JellyRoulette",
                EmbeddedResourcePath = ConfigPageResource,
                EnableInMainMenu = true,
                MenuSection = "Plugins",
                // Material Icons glyph name (used by Jellyfin web).
                MenuIcon = "casino"
            }
        ];
    }

    /// <summary>
    /// Helper to build embedded resource names without repeating literals.
    /// </summary>
    /// <param name="fileName">File name inside the Web folder.</param>
    /// <returns>The logical path of the embedded resource.</returns>
    internal static string WebResource(string fileName)
        => string.Format(CultureInfo.InvariantCulture, "{0}.Web.{1}", typeof(Plugin).Namespace, fileName);
}
