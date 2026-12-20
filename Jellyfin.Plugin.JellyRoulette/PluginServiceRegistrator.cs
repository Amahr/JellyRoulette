using System.Text;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.JellyRoulette;

/// <summary>
/// Hook into Jellyfin's dependency injection container.
/// </summary>
/// <remarks>
/// Jellyfin scans the plugin assembly for a class implementing
/// <see cref="IPluginServiceRegistrator"/> and invokes it on startup (must have a
/// parameterless constructor). Here we register:
/// <list type="bullet">
///   <item><description><see cref="Services.IRandomMediaService"/> -> injected into the controller.</description></item>
///   <item><description><see cref="Services.UiInjectionStartupFilter"/> -> middleware that injects our web entry point.</description></item>
/// </list>
/// </remarks>
public sealed class PluginServiceRegistrator : IPluginServiceRegistrator
{
    /// <inheritdoc />
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddSingleton<Services.IRandomMediaService, Services.RandomMediaService>();

        // IStartupFilter is the standard ASP.NET Core mechanism to prepend middleware
        // to the pipeline without modifying server code.
        serviceCollection.AddSingleton<IStartupFilter, Services.UiInjectionStartupFilter>();
    }
}
