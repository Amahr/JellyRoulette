using System.Xml.Serialization;
using Jellyfin.Plugin.JellyRoulette.Configuration;
using Xunit;

namespace JellyRoulette.Tests;

/// <summary>
/// Tests for <see cref="PluginConfiguration"/> XML serialization compatibility.
/// </summary>
public class PluginConfigurationTests
{
    [Fact]
    public void XmlDeserialize_LegacyFloatingButtonModeElement_IsIgnoredCleanly()
    {
        const string legacyXml = """
            <?xml version="1.0" encoding="utf-8"?>
            <PluginConfiguration xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                                 xmlns:xsd="http://www.w3.org/2001/XMLSchema">
              <EnableUiInjection>true</EnableUiInjection>
              <FloatingButtonMode>Always</FloatingButtonMode>
              <DefaultMediaType>movie</DefaultMediaType>
              <DefaultUnwatchedOnly>true</DefaultUnwatchedOnly>
              <SpinDurationMs>3000</SpinDurationMs>
              <WheelCandidates>16</WheelCandidates>
              <MaxGenreChips>25</MaxGenreChips>
            </PluginConfiguration>
            """;

        var serializer = new XmlSerializer(typeof(PluginConfiguration));
        using var reader = new StringReader(legacyXml);
        var config = Assert.IsType<PluginConfiguration>(serializer.Deserialize(reader));

        Assert.True(config.EnableUiInjection);
        Assert.Equal("movie", config.DefaultMediaType);
        Assert.True(config.DefaultUnwatchedOnly);
        Assert.Equal(3000, config.SpinDurationMs);
        Assert.Equal(16, config.WheelCandidates);
        Assert.Equal(25, config.MaxGenreChips);
    }
}
